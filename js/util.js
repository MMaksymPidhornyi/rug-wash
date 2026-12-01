export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const TAU = Math.PI * 2;

export function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];

export function hexRgb(h) {
  h = h.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
export function rgbHex(c) {
  return '#' + c.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
}
export function mixHex(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return rgbHex(A.map((v, i) => lerp(v, B[i], t)));
}
export const lighten = (h, t) => mixHex(h, '#ffffff', t);
export const darken = (h, t) => mixHex(h, '#000000', t);

// tileable value noise shared by dirt generation and shaders
export const NS = 256;
export const NOISE = new Float32Array(NS * NS);
(() => {
  const r = rng(1234);
  for (const [gs, amp] of [[4, 0.45], [8, 0.26], [16, 0.15], [32, 0.09], [64, 0.05]]) {
    const grid = new Float32Array(gs * gs).map(() => r());
    const cell = NS / gs;
    for (let y = 0; y < NS; y++) {
      const gy = y / cell, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy);
      const a0 = (y0 % gs) * gs, a1 = ((y0 + 1) % gs) * gs;
      for (let x = 0; x < NS; x++) {
        const gx = x / cell, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx);
        const b0 = x0 % gs, b1 = (x0 + 1) % gs;
        NOISE[y * NS + x] += amp * lerp(lerp(grid[a0 + b0], grid[a0 + b1], sx), lerp(grid[a1 + b0], grid[a1 + b1], sx), sy);
      }
    }
  }
  let mn = 1e9, mx = -1e9;
  for (const v of NOISE) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
  for (let i = 0; i < NOISE.length; i++) NOISE[i] = (NOISE[i] - mn) / (mx - mn);
})();
export function noiseAt(u, v) {
  let x = u * NS, y = v * NS;
  x = ((x % NS) + NS) % NS; y = ((y % NS) + NS) % NS;
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, x1 = (x0 + 1) % NS, y1 = (y0 + 1) % NS;
  return lerp(lerp(NOISE[y0 * NS + x0], NOISE[y0 * NS + x1], fx), lerp(NOISE[y1 * NS + x0], NOISE[y1 * NS + x1], fx), fy);
}
