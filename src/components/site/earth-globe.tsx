"use client";

import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as THREE from "three";
import {
  Canvas,
  useFrame,
  useLoader,
  useThree,
  type ThreeEvent,
} from "@react-three/fiber";
import { cn } from "@/lib/utils";

/**
 * 3D CARBONA globe with Egypt highlighted.
 *
 * The globe can be dragged in every direction and falls back to the static
 * render when WebGL is unavailable.
 */

// View-center meridian of the texture (Africa front and center).
const CENTER_LON = 20;
const DRAG_SCALE = 0.0062;
// Vertical drag limit — lets you reach both poles without the drag axis flipping.
const PITCH_LIMIT = THREE.MathUtils.degToRad(85);

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl")),
    );
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* 3D pieces                                                           */
/* ------------------------------------------------------------------ */

function GlobeMesh({
  reducedMotion,
  onDragChange,
}: {
  reducedMotion: boolean;
  onDragChange?: (dragging: boolean) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const texture = useLoader(THREE.TextureLoader, "/earth-equirect.png");
  const gl = useThree((s) => s.gl);

  const yawBase = useMemo(
    // Camera sits at +z; a longitude L sits at azimuth -L, so facing L needs
    // yaw = -(90° + L). Start with Africa's meridian front and center so Egypt
    // remains visible in the hero framing.
    () => -(Math.PI / 2 + THREE.MathUtils.degToRad(CENTER_LON)),
    [],
  );
  const yaw = useRef(yawBase);
  const pitch = useRef(0);
  const yawInertia = useRef(0);
  const pitchInertia = useRef(0);
  const drag = useRef({ active: false, lastX: 0, lastY: 0 });

  useEffect(() => {
    /* eslint-disable react-hooks/immutability -- three.js textures are configured imperatively by design */
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
    /* eslint-enable react-hooks/immutability */
  }, [texture, gl]);

  const onPointerDown = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      drag.current = { active: true, lastX: e.clientX, lastY: e.clientY };
      yawInertia.current = 0;
      pitchInertia.current = 0;
      onDragChange?.(true);
    },
    [onDragChange],
  );

  /* Window-level tracking so the drag keeps working in every direction,
     even when the cursor leaves the sphere silhouette mid-gesture. */
  const onDragMove = useCallback((e: PointerEvent) => {
    const dx = e.clientX - drag.current.lastX;
    const dy = e.clientY - drag.current.lastY;
    drag.current.lastX = e.clientX;
    drag.current.lastY = e.clientY;
    yaw.current += dx * DRAG_SCALE;
    pitch.current = THREE.MathUtils.clamp(
      pitch.current + dy * DRAG_SCALE,
      -PITCH_LIMIT,
      PITCH_LIMIT,
    );
    yawInertia.current = THREE.MathUtils.clamp(dx * DRAG_SCALE * 60, -2.6, 2.6);
    pitchInertia.current = THREE.MathUtils.clamp(dy * DRAG_SCALE * 60, -2.6, 2.6);
  }, []);

  const endDrag = useCallback(() => {
    if (!drag.current.active) return;
    drag.current.active = false;
    onDragChange?.(false);
  }, [onDragChange]);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (drag.current.active) onDragMove(e);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
    };
  }, [onDragMove, endDrag]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const g = group.current;
    if (!g) return;

    if (!drag.current.active && !reducedMotion) {
      yaw.current += yawInertia.current * dt;
      yawInertia.current *= Math.exp(-dt * 2.4);
      pitch.current = THREE.MathUtils.clamp(
        pitch.current + pitchInertia.current * dt,
        -PITCH_LIMIT,
        PITCH_LIMIT,
      );
      pitchInertia.current *= Math.exp(-dt * 3);
    }

    // XYZ euler order tilts around the screen axis after yaw rotation,
    // giving natural orbit-style movement in every direction.
    g.rotation.set(pitch.current, yaw.current, 0);
  });

  return (
    <group ref={group} rotation={[0, yawBase, 0]}>
      <mesh onPointerDown={onPointerDown}>
        <sphereGeometry args={[1, 96, 64]} />
        <meshLambertMaterial map={texture} />
      </mesh>
    </group>
  );
}

function GlobeSceneInner({
  reducedMotion,
  visible,
}: {
  reducedMotion: boolean;
  visible: boolean;
}) {
  const [dragging, setDragging] = useState(false);

  return (
    <Canvas
      flat
      dpr={[1, 2]}
      frameloop={visible ? (reducedMotion ? "demand" : "always") : "never"}
      camera={{ fov: 38, position: [0, 0.05, 3.3] }}
      gl={{
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      }}
      style={{
        position: "absolute",
        inset: 0,
        cursor: dragging ? "grabbing" : "grab",
        touchAction: "pan-y",
      }}
    >
      {/* Soft studio lighting — warm key top-left like the painted reference.
          three.js r155+ Lambert divides by π, so intensities are ~π-scaled. */}
      <ambientLight intensity={2.55} />
      <directionalLight position={[-2.4, 2.8, 3.4]} intensity={1.05} color="#fff3e2" />
      <directionalLight position={[2.6, -1.2, 2.2]} intensity={0.5} color="#ffe6c4" />
      <Suspense fallback={null}>
        <GlobeMesh
          reducedMotion={reducedMotion}
          onDragChange={setDragging}
        />
      </Suspense>
    </Canvas>
  );
}

/** Static fallback — the circular-cropped brand render. */
function GlobeFallback({ className }: { className?: string }) {
  return (
    <img
      src="/earth-hero.png"
      alt=""
      draggable={false}
      className={cn(
        "pointer-events-none absolute inset-0 h-full w-full object-contain",
        className,
      )}
    />
  );
}

class GlobeErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function EarthGlobe({ className }: { className?: string }) {
  const [webgl] = useState(() => webglAvailable());
  const [reducedMotion, setReducedMotion] = useState(false);
  const [visible, setVisible] = useState(true);
  const wrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const node = wrapper.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => setVisible(entries.some((e) => e.isIntersecting)),
      { threshold: 0.05 },
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);

  const showCanvas = webgl;

  return (
    <div ref={wrapper} className={cn("relative", className)}>
      {/* static render beneath the canvas: instant first paint + WebGL fallback */}
      <GlobeFallback
        className={cn(
          "transition-opacity duration-500",
          showCanvas && visible ? "opacity-0" : "opacity-100",
        )}
      />
      {showCanvas && (
        <GlobeErrorBoundary
          fallback={<GlobeFallback className="opacity-100" />}
        >
          <GlobeSceneInner
            reducedMotion={reducedMotion}
            visible={visible}
          />
        </GlobeErrorBoundary>
      )}
    </div>
  );
}
