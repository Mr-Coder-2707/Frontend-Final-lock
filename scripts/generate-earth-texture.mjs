/**
 * Generates the CARBONA globe assets in the hand-painted physical-globe
 * style of the brand reference image: a deep teal ocean, warm sand
 * landmasses with olive savanna, temperate green and dark forest
 * vegetation patches, cream polar ice, a soft coast glow and painterly
 * mottling — painted over real Natural Earth geography, full 360°.
 *
 * Outputs:
 *   public/earth-equirect.png  4096 x 2048  (WebGL texture)
 *   public/earth-hero.png      1600 x 1600  (static fallback render,
 *                               orthographic sphere with studio lighting)
 *
 * Usage: node scripts/generate-earth-texture.mjs
 * Input: node_modules/world-atlas/countries-50m.json (Natural Earth)
 */

import { readFileSync } from "node:fs";
import * as d3 from "d3-geo";
import * as topojson from "topojson-client";
import sharp from "sharp";

const W = 4096;
const H = 2048;
const HERO = 1600;

/* ----------------------------- palette ----------------------------- */
/* Sampled from the painted-globe reference.                           */
const OCEAN_MID = [0x22, 0x5b, 0x44];
const OCEAN_EQUATOR = [0x2b, 0x6a, 0x4f];
const OCEAN_DEEP = [0x14, 0x3e, 0x2c];
const SHALLOW = [0x33, 0x74, 0x57];
const SAND_LIGHT = [0xec, 0xd2, 0xa2];
const SAND_BASE = [0xdf, 0xb7, 0x78];
const SAND_DEEP = [0xc4, 0x9a, 0x56];
const SAVANNA = [0xb3, 0xa5, 0x5c];
const TEMPERATE = [0x80, 0x8b, 0x3a];
const FOREST = [0x35, 0x63, 0x3b];
const TUNDRA = [0xc9, 0xb0, 0x75];
const LAND_EDGE = [0xa5, 0x89, 0x4f];
const EGYPT_HIGHLIGHT = [0x3f, 0x7d, 0x51];
const ICE_LIGHT = [0xf9, 0xef, 0xd8];
const ICE_BASE = [0xf2, 0xe4, 0xc6];
const ICE_DARK = [0xe4, 0xd2, 0xa8];

/* --------------------------- geography ----------------------------- */
const topo = JSON.parse(
  readFileSync("node_modules/world-atlas/countries-50m.json", "utf8"),
);
const countries = topojson.feature(topo, topo.objects.countries);
const egypt = countries.features.find(
  (country) => country.properties?.name === "Egypt",
);
if (!egypt) throw new Error("Egypt is missing from the Natural Earth dataset");

// Plate carrée: lon -180..180 maps to x 0..W, lat 90..-90 maps to y 0..H.
const projection = d3
  .geoEquirectangular()
  .scale(W / (2 * Math.PI))
  .translate([W / 2, H / 2])
  .rotate([0, 0]);
const path = d3.geoPath(projection);

const landPaths = [];
const icePaths = [];
for (const feature of countries.features) {
  const name = feature.properties?.name ?? "";
  const d = path(feature);
  if (!d) continue;
  if (name === "Antarctica" || name === "Greenland") icePaths.push(d);
  else landPaths.push(d);
}
const allLand = [...landPaths, ...icePaths].join(" ");

/* ------------------------ rasterized masks ------------------------- */
async function renderMask(svg) {
  const { data } = await sharp(Buffer.from(svg))
    .toColourspace("b-w")
    .raw()
    .toBuffer({ resolveWithObject: true });
  return data; // Uint8Array W*H
}

const maskSvg = (d) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
  `<rect width="${W}" height="${H}" fill="#000"/>` +
  `<path d="${d}" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>`;

console.log("rasterizing masks…");
const landMask = await renderMask(maskSvg(allLand));
const iceMask = await renderMask(maskSvg(icePaths.join(" ")));
const egyptMask = await renderMask(maskSvg(path(egypt)));

// Blurred land silhouette = shallow-water halo hugging every coastline.
const glowHalf = 2048;
const glowBuf = await sharp(Buffer.from(maskSvg(allLand)))
  .resize(glowHalf, glowHalf / 2)
  .blur(12)
  .toColourspace("b-w")
  .raw()
  .toBuffer();

/* --------------------------- value noise --------------------------- */
function hash2(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Tileable in x (the texture wraps around the sphere seamlessly).
function valueNoise(x, y, periodX, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const wrap = (i) => ((i % periodX) + periodX) % periodX;
  const a = hash2(wrap(x0), y0, seed);
  const b = hash2(wrap(x0 + 1), y0, seed);
  const c = hash2(wrap(x0), y0 + 1, seed);
  const d = hash2(wrap(x0 + 1), y0 + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(nx, ny, periodX, seed, octaves) {
  let v = 0;
  let amp = 0.5;
  let f = 1;
  let tot = 0;
  for (let o = 0; o < octaves; o++) {
    v += amp * valueNoise(nx * f, ny * f, Math.round(periodX * f), seed + o * 101);
    tot += amp;
    amp *= 0.5;
    f *= 2;
  }
  return v / tot;
}

// Precomputed noise grids (sampled bilinearly per pixel).
const GW = 1024;
const GH = 512;
function makeGrid(freq, seed, octaves) {
  const g = new Float32Array(GW * GH);
  const period = Math.max(2, Math.round(GW / freq));
  for (let y = 0; y < GH; y++) {
    for (let x = 0; x < GW; x++) {
      // x wraps: use lattice period = GW/freq so column 0 == column GW.
      g[y * GW + x] = fbm((x / GW) * period, (y / GH) * (period / 2), period, seed, octaves);
    }
  }
  return g;
}
console.log("building noise fields…");
const gA = makeGrid(56, 0x9e37, 3); // large soft patches
const gB = makeGrid(18, 0x51f3, 4); // painterly detail

function sampleGrid(g, fx, fy) {
  // fx in [0, GW), wraps; fy clamps.
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = Math.max(0, Math.min(GH - 1.001, fy - y0));
  const ya = Math.max(0, Math.min(GH - 1, y0));
  const yb = Math.min(GH - 1, ya + 1);
  const xa = ((x0 % GW) + GW) % GW;
  const xb = (xa + 1) % GW;
  const a = g[ya * GW + xa];
  const b = g[ya * GW + xb];
  const c = g[yb * GW + xa];
  const d = g[yb * GW + xb];
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

/* ---------------------------- helpers ------------------------------ */
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (c, d, t) => [
  c[0] + (d[0] - c[0]) * t,
  c[1] + (d[1] - c[1]) * t,
  c[2] + (d[2] - c[2]) * t,
];

/* ------------------------- biome regions --------------------------- */
// Soft rectangles in geographic space, blended with noisy borders.
const DESERTS = [
  { lat: [13.5, 31], lon: [-17, 34], w: 1.0 },    // Sahara
  { lat: [12, 31.5], lon: [33.5, 59], w: 0.95 },  // Arabia
  { lat: [23, 33], lon: [58, 76], w: 0.75 },      // Iran / Thar
  { lat: [35, 48.5], lon: [51, 95], w: 0.62 },    // Central Asian deserts
  { lat: [-33.5, -16.5], lon: [11.5, 26], w: 0.85 }, // Kalahari / Namib
  { lat: [-32.5, -18.5], lon: [113, 148], w: 0.9 },  // Australian interior
  { lat: [-34, -15], lon: [-72.5, -65.5], w: 0.8 },  // Atacama / Peru
  { lat: [23, 41], lon: [-119, -99], w: 0.7 },    // SW US / Mexico
  { lat: [-2.5, 11.5], lon: [37, 52], w: 0.5 },   // Horn of Africa
  { lat: [-25, -13], lon: [-47, -37], w: 0.4 },   // NE Brazil
  { lat: [-26, -19], lon: [43, 50], w: 0.5 },     // Madagascar south
];
const FORESTS = [
  { lat: [-11.5, 6], lon: [-77, -50], w: 0.92 },  // Amazon
  { lat: [-7.5, 6.5], lon: [8, 30.5], w: 0.88 },  // Congo basin
  { lat: [4, 12], lon: [-15.5, 8], w: 0.65 },     // West African coast
  { lat: [-10.5, 11.5], lon: [93, 152], w: 0.85 },// Maritime Southeast Asia
  { lat: [17, 30.5], lon: [97, 121], w: 0.6 },    // Indochina / S China
  { lat: [8, 20], lon: [72.5, 78], w: 0.45 },     // Western Ghats
  { lat: [26, 36], lon: [-97, -80], w: 0.5 },     // SE US
];
const TEMPERATES = [
  { lat: [36, 61], lon: [-10.5, 61], w: 0.8 },    // Europe
  { lat: [30, 54], lon: [-101, -62], w: 0.75 },   // Eastern North America
  { lat: [35, 58], lon: [-128, -113], w: 0.6 },   // Pacific Northwest
  { lat: [31, 51], lon: [101, 135], w: 0.7 },     // Eastern Asia
  { lat: [31, 44.5], lon: [126, 142], w: 0.7 },   // Japan / Korea
  { lat: [-41, -20], lon: [-70, -47], w: 0.6 },   // Pampas / S Brazil
  { lat: [-47, -34], lon: [165, 179], w: 0.7 },   // New Zealand
  { lat: [35, 42], lon: [26, 44], w: 0.4 },       // Anatolia / Levant
];
const SAVANNAS = [
  { lat: [4.5, 15.5], lon: [-18, 41], w: 0.85 },  // Sahel / Sudania
  { lat: [-17, 4], lon: [9, 41], w: 0.65 },       // Miombo / East Africa
  { lat: [-18, 6], lon: [-72, -46], w: 0.5 },     // Cerrado / Llanos
  { lat: [8, 27], lon: [70, 88], w: 0.45 },       // India
  { lat: [-38, -19], lon: [141, 153.5], w: 0.55 },// Australia east coast
];

function rectInfluence(lat, lon, r, feather) {
  const la0 = Math.min(r.lat[0], r.lat[1]);
  const la1 = Math.max(r.lat[0], r.lat[1]);
  const lo0 = Math.min(r.lon[0], r.lon[1]);
  const lo1 = Math.max(r.lon[0], r.lon[1]);
  const dLat = Math.max(la0 - lat, lat - la1, 0);
  const dLon = Math.max(lo0 - lon, lon - lo1, 0);
  const d = Math.max(dLat, dLon);
  if (d >= feather) return 0;
  return ((1 - d / feather) ** 0.7) * r.w;
}

const maxOf = (list, lat, lon, feather) => {
  let m = 0;
  for (const r of list) m = Math.max(m, rectInfluence(lat, lon, r, feather));
  return m;
};

const defaultTemperate = (absLat) =>
  0.42 * smoothstep(30, 38, absLat) * (1 - smoothstep(56, 68, absLat));
const defaultSavanna = (absLat) => 0.32 * smoothstep(3, 8, absLat) * (1 - smoothstep(15, 22, absLat));
const defaultForest = (absLat) => 0.3 * (1 - smoothstep(2, 8, absLat));
const tundraMix = (absLat) => 0.7 * smoothstep(64, 73, absLat);

/* --------------------------- pixel loop ---------------------------- */
console.log("painting texture…");
const out = Buffer.alloc(W * H * 3);
const landNoEdge = new Uint8Array(W * H); // land pixels not touching water

for (let y = 0; y < H; y++) {
  const lat = 90 - (180 * (y + 0.5)) / H;
  const fy = (y / H) * GH;
  const row = y * W;
  const glowRow = (y >> 1) * glowHalf;
  for (let x = 0; x < W; x++) {
    const lon = -180 + (360 * (x + 0.5)) / W;
    const i = row + x;
    const fx = (x / W) * GW;
    const nA = sampleGrid(gA, fx, fy);
    const nB = sampleGrid(gB, fx, fy);

    let col;
    const isIce = iceMask[i] > 110;
    const isLand = landMask[i] > 110;

    if (isIce) {
      col = mix(ICE_DARK, ICE_LIGHT, 0.25 + 0.75 * nB);
      col = mix(col, ICE_BASE, 0.35);
    } else if (isLand) {
      // Organic region borders: wobble the coordinates with noise.
      const latP = lat + (nA - 0.5) * 8;
      const lonP = lon + (nB - 0.5) * 10;
      const absLat = Math.abs(latP);

      let d = maxOf(DESERTS, latP, lonP, 7);
      // Forests win where they overlap savanna belts (Congo, Amazon fringes).
      let f = Math.max(maxOf(FORESTS, latP, lonP, 8), defaultForest(absLat)) * (1 - 0.85 * d);
      let s = Math.max(maxOf(SAVANNAS, latP, lonP, 9), defaultSavanna(absLat)) * (1 - Math.max(d, f));
      let t = Math.max(maxOf(TEMPERATES, latP, lonP, 8), defaultTemperate(absLat)) * (1 - Math.max(d, f, s));
      // Painterly patchiness on every factor.
      d *= 0.55 + 0.6 * nB;
      s *= 0.6 + 0.7 * nB;
      t *= 0.55 + 0.7 * nA;
      f *= 0.65 + 0.6 * nA;
      d = clamp01(d);
      f = clamp01(f);
      s = clamp01(s);
      t = clamp01(t);

      // Base: warm sand with dune blotches.
      col = mix(SAND_DEEP, SAND_LIGHT, 0.3 + 0.55 * nB);
      col = mix(col, SAND_BASE, 0.3);
      col = mix(col, SAVANNA, s);
      col = mix(col, TEMPERATE, t);
      col = mix(col, FOREST, f);
      // Tundra fade toward the poles.
      col = mix(col, TUNDRA, tundraMix(absLat) * (1 - f));
      // Gentle value variation so large masses never look flat.
      col = mix(col, [col[0] * 0.93, col[1] * 0.93, col[2] * 0.93], 0.35 * (1 - nA));

      landNoEdge[i] = 1;
    } else {
      const tLat = Math.abs(lat) / 90;
      col = mix(OCEAN_MID, OCEAN_DEEP, smoothstep(0.45, 0.95, tLat));
      col = mix(col, OCEAN_EQUATOR, (1 - smoothstep(0.12, 0.45, tLat)) * 0.4);
      // Painterly water mottling.
      const m = (nA - 0.5) * 2;
      if (m > 0) col = mix(col, OCEAN_EQUATOR, m * 0.26);
      else col = mix(col, OCEAN_DEEP, -m * 0.26);
      // Shallow-water halo along every coast.
      const gv = glowBuf[glowRow + (x >> 1)] / 255;
      col = mix(col, SHALLOW, smoothstep(0.1, 0.75, gv) * 0.45);
    }

    if (egyptMask[i] > 110) col = mix(col, EGYPT_HIGHLIGHT, 0.75);

    const o = i * 3;
    out[o] = Math.max(0, Math.min(255, Math.round(col[0])));
    out[o + 1] = Math.max(0, Math.min(255, Math.round(col[1])));
    out[o + 2] = Math.max(0, Math.min(255, Math.round(col[2])));
  }
}

// Darkened rim on the land side of every coastline (painterly definition).
// Ice keeps its clean cream edge — no muddy rim on Greenland/Antarctica.
for (let y = 0; y < H; y++) {
  const row = y * W;
  for (let x = 0; x < W; x++) {
    const i = row + x;
    if (!landNoEdge[i] || iceMask[i] > 110) continue;
    const touchesWater =
      x === 0 ||
      x === W - 1 ||
      y === 0 ||
      y === H - 1 ||
      landMask[i - 1] <= 110 ||
      landMask[i + 1] <= 110 ||
      landMask[i - W] <= 110 ||
      landMask[i + W] <= 110;
    if (!touchesWater) continue;
    const o = i * 3;
    const target = LAND_EDGE;
    for (let k = 0; k < 3; k++) {
      out[o + k] = Math.round(out[o + k] * 0.55 + target[k] * 0.45);
    }
  }
}

await sharp(out, { raw: { width: W, height: H, channels: 3 } })
  .png({ compressionLevel: 9 })
  .toFile("public/earth-equirect.png");
console.log(`earth-equirect.png written (${W}x${H})`);

/* ------------------- static hero fallback render ------------------- */
/* Orthographic sphere with warm studio lighting, matching the 3D view  */
/* (Africa front and center, slight northern tilt, key light top-left). */
console.log("rendering hero fallback…");
const C_LAT = 10;
const C_LON = 20;
const B0 = (C_LAT * Math.PI) / 180;
const sinB0 = Math.sin(B0);
const cosB0 = Math.cos(B0);

const hero = Buffer.alloc(HERO * HERO * 4);
const L = [-0.42, 0.55, 0.72];
const Llen = Math.hypot(...L);
L[0] /= Llen; L[1] /= Llen; L[2] /= Llen;

for (let py = 0; py < HERO; py++) {
  const v = (HERO / 2 - py) / (HERO / 2) * 0.985; // up positive, inset for AA
  for (let px = 0; px < HERO; px++) {
    const u = (px - HERO / 2) / (HERO / 2) * 0.985;
    const rho = Math.hypot(u, v);
    const o = (py * HERO + px) * 4;
    if (rho >= 1) continue; // alpha stays 0
    const c = Math.asin(Math.min(1, rho));
    const sinC = Math.sin(c);
    const cosC = Math.cos(c);
    const lat = (Math.asin(Math.max(-1, Math.min(1, cosC * sinB0 + (v * sinC * cosB0) / rho))) * 180) / Math.PI;
    const lon =
      C_LON +
      (Math.atan2(u * sinC, rho * cosB0 * cosC - v * sinB0 * cosB0) * 180) / Math.PI;

    // Bilinear texture sample.
    const tx = ((lon + 180) / 360) * W - 0.5;
    const ty = ((90 - lat) / 180) * H - 0.5;
    const x0 = Math.floor(tx);
    const y0 = Math.max(0, Math.min(H - 2, Math.floor(ty)));
    const tfx = tx - x0;
    const tfy = Math.max(0, Math.min(1, ty - y0));
    const xa = ((x0 % W) + W) % W;
    const xb = (xa + 1) % W;
    const ia = (y0 * W + xa) * 3;
    const ib = (y0 * W + xb) * 3;
    const ic = ((y0 + 1) * W + xa) * 3;
    const id = ((y0 + 1) * W + xb) * 3;
    let r =
      out[ia] * (1 - tfx) * (1 - tfy) + out[ib] * tfx * (1 - tfy) +
      out[ic] * (1 - tfx) * tfy + out[id] * tfx * tfy;
    let g =
      out[ia + 1] * (1 - tfx) * (1 - tfy) + out[ib + 1] * tfx * (1 - tfy) +
      out[ic + 1] * (1 - tfx) * tfy + out[id + 1] * tfx * tfy;
    let b =
      out[ia + 2] * (1 - tfx) * (1 - tfy) + out[ib + 2] * tfx * (1 - tfy) +
      out[ic + 2] * (1 - tfx) * tfy + out[id + 2] * tfx * tfy;

    // Studio lighting: warm key from top-left, gentle ambient falloff.
    const nz = cosC;
    const diff = Math.max(0, u * L[0] + v * L[1] + nz * L[2]);
    const shade = 0.8 + 0.3 * diff;
    r = Math.min(255, r * shade * 1.02);
    g = Math.min(255, g * shade * 0.99);
    b = Math.min(255, b * shade * 0.94);

    const alpha = Math.max(0, Math.min(1, (1 - rho) * 130));
    hero[o] = Math.round(r);
    hero[o + 1] = Math.round(g);
    hero[o + 2] = Math.round(b);
    hero[o + 3] = Math.round(alpha * 255);
  }
}

await sharp(hero, { raw: { width: HERO, height: HERO, channels: 4 } })
  .png({ compressionLevel: 9 })
  .toFile("public/earth-hero.png");
console.log(`earth-hero.png written (${HERO}x${HERO})`);
