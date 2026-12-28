/**
 * Ink-blot theme transition based on Sergei Durgalian's shader-masked View Transition.
 * MIT License. Copyright (c) 2026 Sergei Durgalian, create-products.com/en/design.
 * Free to use, copy and modify with this notice kept.
 */
import { flushSync } from "react-dom";

type ThemeValue = "light" | "dark" | "system";
type EffectiveTheme = "light" | "dark";

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => ViewTransitionLike;
};

interface WipeOrigin {
  x: number;
  y: number;
}

const DEFAULTS = {
  noise: 1.1,
  soft: 7.5,
  drift: 0.55,
  dur: 2.5,
} as const;

const NS = "http://www.w3.org/2000/svg";
const MARGIN = 120; // margin of the noise image at the edges so it can drift
const AMP = 0.095; // gentler noise strength for a calmer, smoother front

const NOISE_FRAG = [
  "precision highp float;",
  "uniform vec2 uRes; uniform float uScale; uniform float uNoise;",
  "float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }",
  "float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);",
  "  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),u.x), mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),u.x), u.y); }",
  "float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return v; }",
  "void main(){",
  "  vec2 px = gl_FragCoord.xy * uScale;",
  "  vec2 q = px / 320.0 * uNoise;",
  "  vec2 w = vec2(fbm(q), fbm(q + vec2(5.2, 1.3)));",
  "  float n = 0.5 + (fbm(q + 2.6*w) - 0.5) * 1.5;",
  "  float ridge = 1.0 - abs(2.0*fbm(q*1.8 + 3.0*w) - 1.0);",
  "  n -= smoothstep(0.8, 0.97, ridge) * 0.3;",
  "  n = clamp(n, 0.0, 1.0);",
  "  gl_FragColor = vec4(n, n, n, 1.0);",
  "}",
].join("\n");

let initialized = false;
let busy = false;
let noiseReady = false;
let noiseUrl: string | null = null;
let rebuildTimer = 0;

let maskEl: SVGMaskElement | null = null;
let rectEl: SVGRectElement | null = null;
let fxEl: SVGFilterElement | null = null;
let distEl: SVGRadialGradientElement | null = null;
let noiseEl: SVGFEImageElement | null = null;
let driftEl: SVGFEOffsetElement | null = null;
let fieldEl: SVGFECompositeElement | null = null;
let thrEl: SVGFEColorMatrixElement | null = null;

const thr = { k: 1, a: 0 };

function easeSoftInOut(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function resolveEffectiveTheme(theme: ThemeValue): EffectiveTheme {
  if (theme === "dark") return "dark";
  if (theme === "light") return "light";
  if (typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

function resolveOrigin(source?: React.MouseEvent<HTMLElement> | HTMLElement | null): WipeOrigin {
  if (source && "getBoundingClientRect" in source) {
    const rect = source.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  }

  // A mouse click starts from the exact click point; keyboard activation (detail === 0) starts from the button center.
  if (source && "detail" in source && source.detail !== 0 && (source.clientX !== 0 || source.clientY !== 0)) {
    return { x: source.clientX, y: source.clientY };
  }

  if (source && "currentTarget" in source && source.currentTarget instanceof HTMLElement) {
    const rect = source.currentTarget.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  }

  return {
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
  };
}

function buildNoise(): void {
  if (typeof document === "undefined" || !noiseEl) return;

  const w = window.innerWidth + MARGIN * 2;
  const h = window.innerHeight + MARGIN * 2;
  const scale = 2;

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w / scale);
  canvas.height = Math.ceil(h / scale);

  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: false });
  } catch {
    return;
  }
  if (!gl) return; // Without WebGL, the edge falls back cleanly to a plain circle.

  try {
    const compileShader = (type: number, src: string): WebGLShader => {
      const shader = gl!.createShader(type);
      if (!shader) throw new Error("Failed to create shader");
      gl!.shaderSource(shader, src);
      gl!.compileShader(shader);
      if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) {
        throw new Error(gl!.getShaderInfoLog(shader) || "Shader compile error");
      }
      return shader;
    };

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }"));
    gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, NOISE_FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(prog, "uRes"), canvas.width, canvas.height);
    gl.uniform1f(gl.getUniformLocation(prog, "uScale"), scale);
    gl.uniform1f(gl.getUniformLocation(prog, "uNoise"), DEFAULTS.noise);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  } catch {
    return;
  }

  canvas.toBlob((blob) => {
    if (!blob || !noiseEl) return;
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.src = url;
    img
      .decode()
      .catch(() => {})
      .then(() => {
        if (!noiseEl) {
          URL.revokeObjectURL(url);
          return;
        }
        noiseEl.setAttribute("href", url);
        noiseEl.setAttribute("x", String(-MARGIN));
        noiseEl.setAttribute("y", String(-MARGIN));
        noiseEl.setAttribute("width", String(w));
        noiseEl.setAttribute("height", String(h));
        if (noiseUrl) URL.revokeObjectURL(noiseUrl);
        noiseUrl = url;
        noiseReady = true;
      });
  }, "image/png");
}

function scheduleNoise(): void {
  window.clearTimeout(rebuildTimer);
  rebuildTimer = window.setTimeout(buildNoise, 250);
}

/**
 * Mounts the hidden SVG mask and precomputes the marbled WebGL noise texture
 * once during idle time so the first theme toggle runs immediately.
 */
export function initInkWipe(): void {
  if (typeof document === "undefined" || typeof window === "undefined" || initialized) return;
  initialized = true;

  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText = "position:fixed;width:0;height:0;overflow:hidden;pointer-events:none";
  svg.innerHTML =
    "<defs>" +
    '<radialGradient id="inkDist" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></radialGradient>' +
    '<filter id="inkFx" filterUnits="userSpaceOnUse" x="0" y="0" color-interpolation-filters="sRGB">' +
    '<feImage id="inkNoise" preserveAspectRatio="none" result="noise"/>' +
    '<feOffset id="inkDrift" in="noise" result="drift"/>' +
    '<feComposite id="inkField" in="SourceGraphic" in2="drift" operator="arithmetic" k1="0" k4="0" result="field"/>' +
    '<feColorMatrix id="inkThr" in="field" type="matrix"/>' +
    "</filter>" +
    '<mask id="inkMask" maskUnits="userSpaceOnUse" x="0" y="0"><rect id="inkRect" x="0" y="0" fill="url(#inkDist)" filter="url(#inkFx)"/></mask>' +
    "</defs>";
  document.body.appendChild(svg);

  maskEl = svg.querySelector("#inkMask");
  rectEl = svg.querySelector("#inkRect");
  fxEl = svg.querySelector("#inkFx");
  distEl = svg.querySelector("#inkDist");
  noiseEl = svg.querySelector("#inkNoise");
  driftEl = svg.querySelector("#inkDrift");
  fieldEl = svg.querySelector("#inkField");
  thrEl = svg.querySelector("#inkThr");

  window.addEventListener("resize", scheduleNoise);

  const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
  if (idle) {
    idle(buildNoise);
  } else {
    window.setTimeout(buildNoise, 0);
  }
}

function setupMask(x: number, y: number, maxR: number): void {
  const W = window.innerWidth;
  const H = window.innerHeight;
  maskEl?.setAttribute("width", String(W));
  maskEl?.setAttribute("height", String(H));
  rectEl?.setAttribute("width", String(W));
  rectEl?.setAttribute("height", String(H));
  fxEl?.setAttribute("width", String(W));
  fxEl?.setAttribute("height", String(H));

  distEl?.setAttribute("cx", String(x));
  distEl?.setAttribute("cy", String(y));
  distEl?.setAttribute("r", String(maxR));

  // field = (distance + 2*AMP*noise) / (1 + 2*AMP) stays within 0..1 without clipping.
  const a = noiseReady ? AMP : 0;
  fieldEl?.setAttribute("k2", String(1 / (1 + 2 * a)));
  fieldEl?.setAttribute("k3", String((2 * a) / (1 + 2 * a)));

  // Threshold steepness: edge softness is ~2 * soft pixels wide.
  thr.k = Math.max(4, (maxR * (1 + 2 * a)) / (2 * DEFAULTS.soft));
  thr.a = a;
}

function setThreshold(T: number, driftX: number, driftY: number): void {
  const k = thr.k;
  thrEl?.setAttribute("values", `0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  ${-k} 0 0 0 ${k * T}`);
  driftEl?.setAttribute("dx", String(driftX));
  driftEl?.setAttribute("dy", String(driftY));
}

/**
 * Transitions the site theme using a WebGL-seeded marbled ink-blot SVG mask
 * over the View Transitions API. Synchronously updates React + `<html>` inside
 * `startViewTransition` via `flushSync` so nothing flashes.
 */
export function setThemeWithInkWipe(
  nextTheme: ThemeValue,
  setTheme: (theme: string) => void,
  source?: React.MouseEvent<HTMLElement> | HTMLElement | null,
): void {
  if (typeof document === "undefined" || typeof window === "undefined") {
    setTheme(nextTheme);
    return;
  }

  if (busy) return;

  const root = document.documentElement;
  const effectiveNext = resolveEffectiveTheme(nextTheme);
  const effectiveCurrent: EffectiveTheme = root.classList.contains("dark") ? "dark" : "light";

  const applyTheme = () => {
    flushSync(() => {
      root.classList.remove("light", "dark");
      root.classList.add(effectiveNext);
      root.style.colorScheme = effectiveNext;
      setTheme(nextTheme);
    });
  };

  if (effectiveNext === effectiveCurrent) {
    setTheme(nextTheme);
    return;
  }

  const doc = document as DocumentWithViewTransition;
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!doc.startViewTransition || prefersReducedMotion) {
    applyTheme();
    return;
  }

  initInkWipe();

  busy = true;
  const { x, y } = resolveOrigin(source);
  const duration = DEFAULTS.dur * 1000;
  const maxR = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  setupMask(x, y, maxR);
  setThreshold(0, 0, 0);

  root.style.setProperty("--ink-dur", `${duration}ms`);
  root.style.setProperty("--ink-mask", "url(#inkMask)");
  root.dataset.themeWiping = "true";

  const vt = doc.startViewTransition(applyTheme);

  vt.ready
    .then(() => {
      const start = performance.now();
      const frame = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        if (t >= 1) {
          root.style.setProperty("--ink-mask", "linear-gradient(#000, #000)");
          return;
        }
        // Drift slowly slides the marbled noise so the ink front flows organically.
        const s = ((now - start) / 1000) * DEFAULTS.drift * 26;
        setThreshold(
          easeSoftInOut(t) * (1 + 2 / thr.k),
          Math.sin(s / 40) * Math.min(s, MARGIN * 0.9),
          -Math.min(s * 0.6, MARGIN * 0.9),
        );
        requestAnimationFrame(frame);
      };
      frame(start);
    })
    .catch(() => {});

  vt.finished.finally(() => {
    root.style.removeProperty("--ink-mask");
    delete root.dataset.themeWiping;
    busy = false;
  });
}
