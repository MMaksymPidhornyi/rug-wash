// Rug: per-cell contamination layers, their GPU textures, the rug shader and area metrics.
import * as THREE from 'three';
import { clamp, NS, NOISE, noiseAt, rand } from './util.js';
import { DIRT } from './content.js';

export const TOP = 0.032;
const CELLS_PER_M = 112;

// layer -> [texture index, channel]
const PACK = {
  dust: [0, 0], grime: [0, 1], foam: [0, 2], water: [0, 3],
  fade: [1, 0], fdirt: [1, 1], oil: [1, 2], emul: [1, 3],
  wine: [2, 0], oxy: [2, 1], lift: [2, 2], gum: [2, 3],
  frozen: [3, 0], mold: [3, 1], anti: [3, 2], wdirt: [3, 3],
};
export const LAYERS = Object.keys(PACK);

export const noiseTex = (() => {
  const d = new Uint8Array(NS * NS * 4);
  for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) {
    const i = y * NS + x;
    d[i * 4] = NOISE[i] * 255;
    d[i * 4 + 1] = NOISE[x * NS + y] * 255;
    d[i * 4 + 2] = NOISE[((y * 4) % NS) * NS + ((x * 4) % NS)] * 255;
    d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, NS, NS, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
})();

export const U = {
  uM0: { value: null }, uM1: { value: null }, uM2: { value: null }, uM3: { value: null },
  uNoise: { value: noiseTex }, uRound: { value: 0 }, uAspect: { value: 1.5 }, uScale: { value: 1 },
  uShine: { value: -1 }, uTime: { value: 0 }, uRare: { value: 0 },
  uHL0: { value: new THREE.Vector4() }, uHL1: { value: new THREE.Vector4() }, uHL2: { value: new THREE.Vector4() }, uHL3: { value: new THREE.Vector4() }, uHLOn: { value: 0 },
};

export const rugMat = new THREE.MeshPhysicalMaterial({ roughness: 0.92, metalness: 0, sheen: 0.6, sheenRoughness: 0.55, sheenColor: new THREE.Color(0.55, 0.55, 0.55) });
rugMat.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, U);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D uM0; uniform sampler2D uM1; uniform sampler2D uM2; uniform sampler2D uM3; uniform sampler2D uNoise;
uniform float uRound; uniform float uAspect; uniform float uScale; uniform float uShine; uniform float uTime; uniform float uRare;
uniform vec4 uHL0; uniform vec4 uHL1; uniform vec4 uHL2; uniform vec4 uHL3; uniform float uHLOn;`)
    .replace('#include <map_fragment>', `#include <map_fragment>
vec2 ruv = vMapUv;
if (uRound > 0.5 && length(ruv - 0.5) > 0.5) discard;
vec4 m0 = texture2D(uM0, ruv); // dust grime foam water
vec4 m1 = texture2D(uM1, ruv); // fade fdirt oil emul
vec4 m2 = texture2D(uM2, ruv); // wine oxy lift gum
vec4 m3 = texture2D(uM3, ruv); // frozen mold anti wdirt
vec2 nuv = ruv * vec2(1.0, uAspect) * uScale;
float n1 = texture2D(uNoise, nuv * 1.3).r;
float n2 = texture2D(uNoise, nuv * 3.1).g;
float n3 = texture2D(uNoise, nuv * 1.9).b;
float fq1 = texture2D(uNoise, nuv * 0.9 + 0.31).b;
float fq2 = texture2D(uNoise, nuv * 2.07 + 0.57).b;
float fq = fq1 * 0.55 + fq2 * 0.45;
vec3 base = diffuseColor.rgb;
float lum = dot(base, vec3(0.2126, 0.7152, 0.0722));
base = max(mix(vec3(lum), base, 1.15), 0.0);
// faded / dull
float fd = clamp(m1.r * (0.8 + 0.4 * n1), 0.0, 1.0);
vec3 dull = mix(vec3(lum), base, 0.2) * 0.6 + vec3(0.03, 0.024, 0.016);
vec3 col = mix(base, dull, fd);
// grime
float gr = clamp(m0.g * (0.7 + 0.6 * n1), 0.0, 1.0);
vec3 grimeCol = mix(col * vec3(0.26, 0.16, 0.08), vec3(0.055, 0.03, 0.012) * (0.6 + 0.9 * n2), 0.55);
col = mix(col, grimeCol, smoothstep(0.0, 0.7, gr));
// wine stain with darker rim
float wv = m2.r;
float wineA = smoothstep(0.04, 0.3, wv * (0.85 + 0.3 * n2));
float rim = smoothstep(0.06, 0.18, wv) * (1.0 - smoothstep(0.22, 0.5, wv));
vec3 wineCol = mix(vec3(0.085, 0.0, 0.018), vec3(0.03, 0.0, 0.01), rim);
col = mix(col, wineCol + col * 0.05, wineA * 0.94);
// lifted wine residue (pale pink fizz)
float lf = smoothstep(0.05, 0.45, m2.b * (0.6 + 0.6 * fq));
col = mix(col, vec3(0.95, 0.55, 0.7) * (0.8 + 0.25 * fq2), lf * 0.8);
// oil: dark amber with thin-film rainbow
float ov = m1.b;
float oilA = smoothstep(0.04, 0.3, ov * (0.85 + 0.3 * n2));
vec3 irid = 0.5 + 0.5 * cos(6.2831 * (n1 * 2.5 + ov * 1.7 + vec3(0.0, 0.33, 0.67)));
vec3 oilCol = vec3(0.016, 0.009, 0.001) + irid * 0.03 * smoothstep(0.3, 0.9, ov) * (0.5 + n3);
col = mix(col, col * vec3(0.12, 0.09, 0.03) + oilCol, oilA * 0.96);
// emulsion (degreased oil): milky yellow
float em = smoothstep(0.05, 0.4, m1.a * (0.6 + 0.6 * fq));
col = mix(col, vec3(1.0, 0.82, 0.32) * (0.75 + 0.3 * fq2), em * 0.88);
// gum smear, icy when frozen
float gm = smoothstep(0.1, 0.45, m2.a);
vec3 gumCol = mix(vec3(1.0, 0.28, 0.55), vec3(0.62, 0.88, 1.0), smoothstep(0.3, 0.9, m3.r));
col = mix(col, gumCol * (0.85 + 0.2 * n3), gm * 0.92);
// mould: fuzzy dark-green colonies with a pale halo; antiseptic kills it (turns grey)
float mv = m3.g;
float fuzz = texture2D(uNoise, nuv * 7.3 + 0.13).b * 0.6 + fq2 * 0.4;
float moldA = smoothstep(0.08, 0.45, mv * (0.55 + 0.8 * fuzz));
float halo = smoothstep(0.02, 0.2, mv) * (1.0 - moldA);
float dead = smoothstep(0.25, 0.6, m3.b);
vec3 liveCol = mix(vec3(0.003, 0.01, 0.002), vec3(0.035, 0.075, 0.01), smoothstep(0.3, 0.7, fuzz));
liveCol = mix(liveCol, vec3(0.32, 0.38, 0.26), smoothstep(0.78, 0.92, fuzz) * 0.8); // mycelium specks
vec3 deadCol = mix(vec3(0.035, 0.03, 0.025), vec3(0.11, 0.095, 0.075), fuzz);
vec3 moldCol = mix(liveCol, deadCol, dead);
col = mix(col, moldCol, moldA * 0.95);
col = mix(col, col * mix(vec3(0.55, 0.75, 0.45), vec3(0.8), dead), halo * 0.7);
col = mix(col, col + vec3(0.0, 0.015, 0.02), smoothstep(0.2, 0.7, m3.b) * smoothstep(0.02, 0.2, mv) * 0.6);
// dust
float du = clamp(m0.r * (0.55 + 0.8 * n2), 0.0, 1.0);
col = mix(col, vec3(0.30, 0.27, 0.22) * (0.7 + 0.6 * n3), du * 0.8);
// water darkening
float wet = m0.a;
col *= 1.0 - wet * 0.5;
// dirty water: murky brown film that the squeegee pushes away
col = mix(col, vec3(0.075, 0.05, 0.022) * (0.7 + 0.6 * fq2), wet * smoothstep(0.05, 0.7, m3.a) * 0.6);
// foam
float fm = smoothstep(0.2, 0.5, m0.b * (0.45 + 0.9 * fq));
float bub = smoothstep(0.3, 0.7, fq2 * 0.6 + fq1 * 0.4);
vec3 foamCol = mix(vec3(0.97, 0.98, 1.0), vec3(0.45, 0.32, 0.18), clamp(m1.g, 0.0, 1.0) * 0.85) * (0.8 + 0.22 * bub);
col = mix(col, foamCol, fm);
// oxygen remover fizz
float ox = smoothstep(0.08, 0.5, m2.g * (0.5 + 0.8 * fq));
col = mix(col, vec3(0.88, 0.82, 1.0) * (0.8 + 0.25 * bub), ox * 0.55);
// highlight of what the current tool still has to clean
vec4 h0 = step(vec4(0.09), m0) * uHL0; vec4 h1 = step(vec4(0.09), m1) * uHL1; vec4 h2 = step(vec4(0.09), m2) * uHL2; vec4 h3 = step(vec4(0.09), m3) * uHL3;
vec4 hm = max(max(h0, h1), max(h2, h3));
float hl = clamp(max(max(hm.x, hm.y), max(hm.z, hm.w)), 0.0, 1.0);
float stripe = step(0.5, fract((ruv.x + ruv.y * uAspect) * 18.0 * uScale - uTime * 1.2));
float hlGlow = hl * uHLOn * (0.12 + 0.22 * stripe) * (0.6 + 0.4 * sin(uTime * 5.0));
diffuseColor.rgb = col;
float wetAmt = max(max(wet * 0.9, fm * 0.5), max(oilA * (1.0 - em) * 0.95, gm * 0.6));
float clean = (1.0 - fd) * (1.0 - gr) * (1.0 - du) * (1.0 - moldA);
float glint = uRare * clean * step(0.93, texture2D(uNoise, nuv * 6.0).b) * (0.5 + 0.5 * sin(uTime * 4.0 + n1 * 40.0));
float shineBand = exp(-pow((ruv.y * 0.8 + ruv.x * 0.45 - uShine) * 7.0, 2.0)) * step(-0.5, uShine);`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.14, wetAmt);`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += vec3(1.0, 0.96, 0.88) * shineBand * 0.55 + vec3(0.2, 0.85, 1.0) * hlGlow * 0.6 + vec3(1.0, 0.85, 0.4) * glint * 1.4;`);
};

export class Rug {
  constructor({ W, D, round, tex }) {
    this.W = W; this.D = D; this.round = round; this.tex = tex;
    this.gw = Math.round(W * CELLS_PER_M); this.gh = Math.round(D * CELLS_PER_M);
    const N = this.gw * this.gh;
    this.cellArea = (W * D) / N;
    for (const k of LAYERS) this[k] = new Float32Array(N);
    this.inside = new Uint8Array(N);
    this.data = [0, 1, 2, 3].map(() => new Uint8Array(N * 4));
    this.texs = this.data.map(d => { const t = new THREE.DataTexture(d, this.gw, this.gh, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; return t; });
    const list = [];
    for (let y = 0; y < this.gh; y++) for (let x = 0; x < this.gw; x++) {
      const u = (x + 0.5) / this.gw, v = (y + 0.5) / this.gh;
      if (round && (u - 0.5) ** 2 + (v - 0.5) ** 2 > 0.25) continue;
      this.inside[y * this.gw + x] = 1; list.push(y * this.gw + x);
    }
    this.list = Int32Array.from(list);
    this.scratch = new Float32Array(N);
    this.dirty = [0, 0, this.gw - 1, this.gh - 1];
    this.area = {}; this.init = {};
    this.debris = []; this.gumBlobs = [];
  }
  get totalArea() { return this.list.length * this.cellArea; }
  dispose() { this.tex.dispose(); this.texs.forEach(t => t.dispose()); }
  bindUniforms() {
    [U.uM0, U.uM1, U.uM2, U.uM3].forEach((u, i) => (u.value = this.texs[i]));
    U.uRound.value = this.round ? 1 : 0; U.uAspect.value = this.D / this.W; U.uScale.value = this.W / 2;
  }

  // ---- generation ----
  baseDirt(level, amount) {
    const s = level * 0.137, a = this.D / this.W, sc = this.W / 2;
    for (const i of this.list) {
      const u = ((i % this.gw) + 0.5) / this.gw, v = (Math.floor(i / this.gw) + 0.5) / this.gh;
      const n = noiseAt(u * 0.9 * sc + s, v * 0.9 * a * sc + s), n2 = noiseAt(u * 2.3 * sc + 0.31 + s, v * 2.3 * a * sc + 0.7);
      this.dust[i] = clamp(0.5 + 0.6 * n2, 0.3, 1);
      this.grime[i] = clamp((0.25 + 0.75 * n) * amount + 0.25, 0.3, 1);
      this.fade[i] = 1;
    }
  }
  // irregular blob splat into a layer; returns centre
  splat(layer, cx, cz, r, strength = 1, satellites = 4) {
    const blob = (x0, z0, rr, s) => {
      const seed = Math.random() * 10;
      this.forCells(x0, z0, rr * 1.5, rr * 1.5, (i, w, dx, dz) => {
        const d = Math.hypot(dx, dz) / rr, ang = Math.atan2(dz, dx);
        const edge = 0.75 + 0.5 * noiseAt(Math.cos(ang) * 0.6 + seed, Math.sin(ang) * 0.6 + seed);
        const val = clamp((edge - d) * 5, 0, 1) * s;
        if (val > this[layer][i]) this[layer][i] = val;
      });
    };
    blob(cx, cz, r, strength);
    for (let k = 0; k < satellites; k++) {
      const a = Math.random() * Math.PI * 2, d = r * rand(1.1, 1.9);
      blob(cx + Math.cos(a) * d, cz + Math.sin(a) * d, r * rand(0.12, 0.3), strength);
    }
  }

  // ---- spatial helpers ----
  toGrid(wx, wz) { return [(wx / this.W + 0.5) * this.gw, (0.5 - wz / this.D) * this.gh]; }
  onRug(wx, wz, m = 0) {
    if (this.round) return Math.hypot(wx, wz) < this.W / 2 - m;
    return Math.abs(wx) < this.W / 2 - m && Math.abs(wz) < this.D / 2 - m;
  }
  randomPoint(margin) {
    for (let t = 0; t < 60; t++) {
      const x = rand(-this.W / 2, this.W / 2), z = rand(-this.D / 2, this.D / 2);
      if (this.onRug(x, z, margin)) return [x, z];
    }
    return [0, 0];
  }
  // iterate cells within ellipse (world radii rx, rz); fn(i, weight, dxWorld, dzWorld)
  forCells(wx, wz, rx, rz, fn) {
    const [gx, gy] = this.toGrid(wx, wz);
    const rgx = rx / this.W * this.gw, rgy = rz / this.D * this.gh;
    const x0 = Math.max(0, Math.floor(gx - rgx)), x1 = Math.min(this.gw - 1, Math.ceil(gx + rgx));
    const y0 = Math.max(0, Math.floor(gy - rgy)), y1 = Math.min(this.gh - 1, Math.ceil(gy + rgy));
    if (x0 > x1 || y0 > y1) return 0;
    let n = 0;
    for (let y = y0; y <= y1; y++) {
      const dy = (y + 0.5 - gy) / rgy, dy2 = dy * dy; if (dy2 > 1) continue;
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - gx) / rgx, d2 = dx * dx + dy2; if (d2 > 1) continue;
        const i = y * this.gw + x; if (!this.inside[i]) continue;
        fn(i, Math.min(1, (1 - d2) * 2.2), dx * rx, -dy * rz); n++;
      }
    }
    this.markDirty(x0, y0, x1, y1);
    return n;
  }
  // rectangle brush (squeegee blade), rotated by yaw: full weight, soft only at the very ends
  forRect(wx, wz, hx, hz, fn, yaw = 0) {
    const [gx, gy] = this.toGrid(wx, wz);
    const cpm = this.gw / this.W; // cells per metre (same on both axes)
    const R = Math.hypot(hx, hz) * cpm + 1;
    const x0 = Math.max(0, Math.floor(gx - R)), x1 = Math.min(this.gw - 1, Math.ceil(gx + R));
    const y0 = Math.max(0, Math.floor(gy - R)), y1 = Math.min(this.gh - 1, Math.ceil(gy + R));
    if (x0 > x1 || y0 > y1) return 0;
    const c = Math.cos(yaw), s = Math.sin(yaw), hxc = hx * cpm, hzc = Math.max(0.75, hz * cpm);
    let n = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * this.gw + x; if (!this.inside[i]) continue;
      const dx = x + 0.5 - gx, dz = -(y + 0.5 - gy); // grid y grows towards -z
      const u = dx * c - dz * s, v = dx * s + dz * c;
      if (Math.abs(v) > hzc) continue;
      const ex = hxc - Math.abs(u); if (ex < 0) continue;
      fn(i, Math.min(1, ex / (hxc * 0.06 + 0.5))); n++;
    }
    this.markDirty(x0, y0, x1, y1);
    return n;
  }
  sample(layer, wx, wz) {
    const [gx, gy] = this.toGrid(wx, wz), x = Math.floor(gx), y = Math.floor(gy);
    if (x < 0 || y < 0 || x >= this.gw || y >= this.gh) return 0;
    const i = y * this.gw + x; return this.inside[i] ? this[layer][i] : 0;
  }
  // max of a layer inside a brush (cheap test for mistakes)
  maxIn(layer, wx, wz, r, cond) {
    let m = 0;
    const arr = this[layer];
    const [gx, gy] = this.toGrid(wx, wz), rg = r / this.W * this.gw;
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2, d = (k % 2 ? 0.5 : 0.9) * rg;
      const x = Math.floor(gx + Math.cos(a) * d), y = Math.floor(gy + Math.sin(a) * d);
      if (x < 0 || y < 0 || x >= this.gw || y >= this.gh) continue;
      const i = y * this.gw + x;
      if (this.inside[i] && (!cond || cond(i))) m = Math.max(m, arr[i]);
    }
    return Math.max(m, cond ? 0 : this.sample(layer, wx, wz));
  }
  // smear: spread a layer outward inside the brush (wrong-order penalty)
  smear(layer, wx, wz, r, strength = 0.35, cond) {
    const arr = this[layer], sc = this.scratch, gw = this.gw;
    const [gx, gy] = this.toGrid(wx, wz), rg = r / this.W * gw;
    const x0 = Math.max(1, Math.floor(gx - rg)), x1 = Math.min(gw - 2, Math.ceil(gx + rg));
    const y0 = Math.max(1, Math.floor(gy - rg)), y1 = Math.min(this.gh - 2, Math.ceil(gy + rg));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) sc[y * gw + x] = arr[y * gw + x];
    let grown = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * gw + x; if (!this.inside[i] || Math.random() > strength) continue;
      if ((x - gx) ** 2 + (y - gy) ** 2 > rg * rg) continue;
      if (cond && !cond(i)) continue;
      const m = Math.max(sc[i - 1], sc[i + 1], sc[i - gw], sc[i + gw]) * 0.93;
      if (m > arr[i]) { if (arr[i] < 0.08 && m >= 0.08) grown++; arr[i] = m; }
    }
    this.markDirty(x0, y0, x1, y1);
    return grown * this.cellArea;
  }
  markDirty(x0, y0, x1, y1) {
    if (!this.dirty) this.dirty = [x0, y0, x1, y1];
    else { const d = this.dirty; d[0] = Math.min(d[0], x0); d[1] = Math.min(d[1], y0); d[2] = Math.max(d[2], x1); d[3] = Math.max(d[3], y1); }
  }
  markAll() { this.markDirty(0, 0, this.gw - 1, this.gh - 1); }
  upload() {
    if (!this.dirty) return;
    const [x0, y0, x1, y1] = this.dirty, gw = this.gw;
    const [d0, d1, d2, d3] = this.data;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * gw + x, j = i * 4;
      d0[j] = this.dust[i] * 255; d0[j + 1] = this.grime[i] * 255; d0[j + 2] = this.foam[i] * 255; d0[j + 3] = this.water[i] * 255;
      d1[j] = this.fade[i] * 255; d1[j + 1] = this.fdirt[i] * 255; d1[j + 2] = this.oil[i] * 255; d1[j + 3] = this.emul[i] * 255;
      d2[j] = this.wine[i] * 255; d2[j + 1] = this.oxy[i] * 255; d2[j + 2] = this.lift[i] * 255; d2[j + 3] = this.gum[i] * 255;
      d3[j] = this.frozen[i] * 255; d3[j + 1] = this.mold[i] * 255; d3[j + 2] = this.anti[i] * 255; d3[j + 3] = this.wdirt[i] * 255;
    }
    this.texs.forEach(t => (t.needsUpdate = true));
    this.dirty = null;
  }

  // ---- area metrics (m²) ----
  measure() {
    const th = {}; for (const k in DIRT) th[k] = DIRT[k].th;
    const c = {}; for (const k in DIRT) c[k] = 0;
    let gumWarm = 0, wineRaw = 0, grimeDry = 0, moldLive = 0;
    const { dust, grime, foam, water, fade, oil, emul, wine, lift, gum, oxy, frozen, mold, anti } = this;
    for (const i of this.list) {
      if (dust[i] > th.dust) c.dust++;
      if (grime[i] > th.grime) { c.grime++; if (foam[i] < 0.3) grimeDry++; }
      if (foam[i] > th.foam) c.foam++;
      if (water[i] > th.water) c.water++;
      if (fade[i] > th.fade) c.fade++;
      if (oil[i] > th.oil) c.oil++;
      if (emul[i] > th.emul) c.emul++;
      if (wine[i] > th.wine) { c.wine++; if (oxy[i] < 0.15) wineRaw++; }
      if (lift[i] > th.lift) c.lift++;
      if (gum[i] > th.gum) { c.gum++; if (frozen[i] < 0.6) gumWarm++; }
      if (mold[i] > th.mold) { c.mold++; if (anti[i] < 0.5) moldLive++; }
    }
    const A = this.cellArea;
    for (const k in c) this.area[k] = c[k] * A;
    this.area.gumWarm = gumWarm * A; this.area.wineRaw = wineRaw * A; this.area.grimeDry = grimeDry * A; this.area.moldLive = moldLive * A;
    return this.area;
  }
  // live mould creeps into neighbouring cells; returns grown area (m²)
  growMold(prob) {
    const { mold, anti, inside, gw, gh, scratch: sc } = this;
    sc.set(mold);
    let grown = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (const i of this.list) {
      if (sc[i] >= 0.1 || anti[i] > 0.4 || Math.random() > prob) continue;
      const x = i % gw, y = (i / gw) | 0;
      if (x < 1 || y < 1 || x >= gw - 1 || y >= gh - 1) continue;
      let src = -1;
      for (const j of [i - 1, i + 1, i - gw, i + gw]) if (inside[j] && sc[j] > 0.45 && anti[j] < 0.5) { src = j; break; }
      if (src < 0) continue;
      mold[i] = Math.min(1, sc[src] * (0.85 + Math.random() * 0.2)); grown++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 >= 0) this.markDirty(x0, y0, x1, y1);
    return grown * this.cellArea;
  }
  // snap a layer to zero (used to finish the last crumbs)
  clearLayer(layer, k = 1) {
    const a = this[layer];
    for (const i of this.list) a[i] *= 1 - k;
    if (k >= 1) for (const i of this.list) a[i] = 0;
    this.markAll();
  }
}
