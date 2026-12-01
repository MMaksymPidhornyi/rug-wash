// Particles (sprite pool) and procedural audio.
import * as THREE from 'three';
import { rand } from './util.js';
import { TOP } from './rug.js';

function spriteTex(draw, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const TEX = {
  bubble: spriteTex((g) => {
    const grd = g.createRadialGradient(64, 64, 30, 64, 64, 62);
    grd.addColorStop(0, 'rgba(255,255,255,0.03)'); grd.addColorStop(0.72, 'rgba(215,238,255,0.16)');
    grd.addColorStop(0.92, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(255,110,200,0.5)'; g.beginPath(); g.arc(64, 64, 55, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    g.strokeStyle = 'rgba(80,220,255,0.5)'; g.beginPath(); g.arc(64, 64, 55, 1.1 * Math.PI, 1.75 * Math.PI); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.ellipse(42, 40, 13, 7, -0.7, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(86, 88, 4, 0, 7); g.fill();
  }),
  soft: spriteTex((g) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.45, 'rgba(255,255,255,0.65)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  }),
  spark: spriteTex((g) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 40);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#fff';
    for (const rot of [0, Math.PI / 2]) {
      g.save(); g.translate(64, 64); g.rotate(rot);
      g.beginPath(); g.moveTo(0, -62); g.lineTo(7, 0); g.lineTo(0, 62); g.lineTo(-7, 0); g.closePath(); g.fill();
      g.restore();
    }
  }),
  confetti: spriteTex((g) => { g.fillStyle = '#fff'; g.fillRect(40, 52, 48, 24); }),
  splat: spriteTex((g) => {
    // soft wet puddle with a few round droplets around it
    const blob = (x, y, r, a) => {
      const gr = g.createRadialGradient(x, y, r * 0.2, x, y, r);
      gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.75, `rgba(255,255,255,${a * 0.9})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    };
    for (let k = 0; k < 7; k++) { const a = Math.random() * 7, d = Math.random() * 16; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 18 + Math.random() * 14, 0.75); }
    for (let k = 0; k < 9; k++) { const a = Math.random() * 7, d = 40 + Math.random() * 18; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 3 + Math.random() * 5, 0.9); }
  }),
  shard: spriteTex((g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(64, 10); g.lineTo(100, 70); g.lineTo(60, 118); g.lineTo(30, 60); g.closePath(); g.fill(); }),
};

const POOL = 1100;
const parts = [];
let pIdx = 0;
export function initParticles(scene) {
  for (let i = 0; i < POOL; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.soft, transparent: true, depthWrite: false }));
    s.visible = false; scene.add(s);
    parts.push({ s, v: new THREE.Vector3(), age: 0, life: 1, size: 0.05, grow: 0, g: 0, drag: 0, alpha: 1, kind: 0, active: false, ph: 0 });
  }
}
// kind: 0 plain, 1 bubble (wobble + pop), 2 twinkle, 3 spinning
export function spawn(o) {
  const p = parts[pIdx]; pIdx = (pIdx + 1) % POOL;
  p.active = true; p.age = 0; p.life = o.life; p.size = o.size; p.grow = o.grow || 0; p.g = o.g || 0; p.drag = o.drag || 0;
  p.alpha = o.alpha ?? 1; p.kind = o.kind || 0; p.ph = Math.random() * 10; p.floor = !!o.floor; p.onLand = o.onLand || null;
  p.s.position.copy(o.pos); p.v.copy(o.vel || ZERO);
  p.s.material.map = o.tex || TEX.soft; p.s.material.color.set(o.color ?? 0xffffff);
  p.s.material.rotation = o.rot || 0;
  p.s.visible = true; p.s.scale.setScalar(o.size);
  return p;
}
const ZERO = new THREE.Vector3();
export function updateParticles(dt) {
  for (const p of parts) {
    if (!p.active) continue;
    p.age += dt;
    if (p.age >= p.life) { p.active = false; p.s.visible = false; continue; }
    p.v.y -= p.g * dt;
    if (p.drag) p.v.multiplyScalar(Math.max(0, 1 - p.drag * dt));
    p.s.position.addScaledVector(p.v, dt);
    if (p.kind === 1) p.s.position.x += Math.sin(p.age * 3 + p.ph) * 0.02 * dt;
    if (p.onLand && p.v.y < 0) {
      const pp = p.s.position, gy = groundAt(pp.x, pp.z);
      if (pp.y <= gy + 0.004) { p.onLand(pp.x, gy, pp.z, p); p.active = false; p.s.visible = false; continue; }
    }
    if (p.floor && p.s.position.y < TOP + 0.01) { p.s.position.y = TOP + 0.01; p.v.y *= -0.3; p.v.x *= 0.5; p.v.z *= 0.5; }
    const t = p.age / p.life;
    let a = p.alpha * Math.min(1, p.age * 12) * (t > 0.7 ? (1 - t) / 0.3 : 1), sc = p.size * (1 + p.grow * t);
    if (p.kind === 1 && t > 0.9) sc *= 1 + (t - 0.9) * 4;
    if (p.kind === 2) { a = p.alpha * Math.sin(t * Math.PI); p.s.material.rotation += dt * 3; }
    if (p.kind === 3) p.s.material.rotation += dt * 6;
    p.s.material.opacity = a; p.s.scale.setScalar(sc);
  }
}
let groundAt = () => 0;
export function setGround(fn) { groundAt = fn; }

// ---------------- decals: splashes that land on the floor and slowly dry ----------------
const DECALS = 140, decals = [];
let dIdx = 0;
export function initDecals(scene) {
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  for (let i = 0; i < DECALS; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: TEX.splat, transparent: true, depthWrite: false, roughness: 0.08, metalness: 0.1,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.visible = false; m.receiveShadow = true; scene.add(m);
    decals.push({ m, age: 0, life: 1, alpha: 1 });
  }
}
export function spawnDecal(x, y, z, size, color, alpha = 0.7, life = 16) {
  const d = decals[dIdx]; dIdx = (dIdx + 1) % DECALS;
  d.m.position.set(x, y + 0.0015, z); d.m.rotation.y = Math.random() * 7;
  d.m.scale.set(size * (0.8 + Math.random() * 0.4), 1, size * (0.8 + Math.random() * 0.4));
  d.m.material.color.set(color); d.m.material.opacity = alpha; d.m.visible = true;
  d.age = 0; d.life = life; d.alpha = alpha;
}
export function clearDecals() { for (const d of decals) d.m.visible = false; }
export function updateDecals(dt) {
  for (const d of decals) {
    if (!d.m.visible) continue;
    d.age += dt;
    const t = d.age / d.life;
    if (t >= 1) { d.m.visible = false; continue; }
    d.m.material.opacity = d.alpha * (t > 0.55 ? (1 - t) / 0.45 : 1);
  }
}

export const count = n => Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
// spray particles travelling from a nozzle to random points in a disc
export function sprayTo(from, cx, cz, r, rate, dt, speed, opts) {
  for (let k = count(rate * dt); k--;) {
    const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r;
    const to = new THREE.Vector3(cx + Math.cos(a) * d, TOP + 0.015, cz + Math.sin(a) * d);
    const life = from.distanceTo(to) / speed;
    spawn({ pos: from, vel: to.sub(from).divideScalar(life), life, size: rand(0.025, 0.045), alpha: 0.9, ...opts,
      color: typeof opts.color === 'function' ? opts.color() : opts.color });
  }
}

// ---------------- audio ----------------
let actx = null, nGain, nFilt, oGain, osc, master, muted = true;
export function initAudio(m) {
  muted = m;
  if (actx) return;
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    master = actx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(actx.destination);
    const buf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = actx.createBufferSource(); src.buffer = buf; src.loop = true;
    nFilt = actx.createBiquadFilter(); nGain = actx.createGain(); nGain.gain.value = 0;
    src.connect(nFilt); nFilt.connect(nGain); nGain.connect(master); src.start();
    osc = actx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 60;
    const of = actx.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 300;
    oGain = actx.createGain(); oGain.gain.value = 0;
    osc.connect(of); of.connect(oGain); oGain.connect(master); osc.start();
  } catch (e) { actx = null; }
}
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.8; }
const SND = {
  vac: { t: 'lowpass', f: 1600, q: 0.8, g: 0.16, hz: 120, hg: 0.05 },
  scrub: { t: 'lowpass', f: 600, q: 1.2, g: 0.3, hz: 46, hg: 0.09 },
  rinse: { t: 'highpass', f: 1800, q: 0.5, g: 0.18 },
  squeegee: { t: 'bandpass', f: 900, q: 2.5, g: 0.22 },
  scraper: { t: 'bandpass', f: 2200, q: 3, g: 0.12 },
  spray: { t: 'bandpass', f: 3200, q: 0.8, g: 0.26 },
};
export function toolSound(key, on, amt = 1) {
  if (!actx) return;
  const s = SND[key] || SND.spray, t = actx.currentTime;
  nFilt.type = s.t; nFilt.frequency.setTargetAtTime(s.f, t, 0.05); nFilt.Q.value = s.q;
  nGain.gain.setTargetAtTime(on ? s.g * amt : 0, t, 0.06);
  if (s.hz) osc.frequency.setTargetAtTime(s.hz, t, 0.1);
  oGain.gain.setTargetAtTime(on && s.hg ? s.hg : 0, t, 0.08);
}
function tone(freq, delay, dur, type = 'sine', vol = 0.15, slide = 0) {
  if (!actx) return;
  const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
export const sfx = {
  coin: () => { tone(988, 0, 0.09, 'square', 0.06); tone(1319, 0.08, 0.22, 'square', 0.06); },
  pop: () => tone(rand(500, 700), 0, 0.08, 'sine', 0.08, 2.2),
  crack: () => { tone(1800, 0, 0.06, 'square', 0.05, 0.5); tone(900, 0.03, 0.12, 'triangle', 0.08, 0.6); },
  done: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.22, 'triangle', 0.1)),
  oops: () => { tone(330, 0, 0.18, 'sawtooth', 0.06, 0.7); tone(220, 0.12, 0.25, 'sawtooth', 0.06, 0.7); },
  win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.35, 'triangle', 0.13)),
  click: () => tone(880, 0, 0.05, 'sine', 0.06),
};
