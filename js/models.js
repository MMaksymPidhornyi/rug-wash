// Environment (washing bay) and the 3D tool models.
import * as THREE from 'three';
import { rand } from './util.js';

export const MAT = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.05, ...o });
export function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m); return m;
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function tileTexture(base, grout, aniso) {
  const t = canvasTex(256, 256, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.03})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 8, 2 + Math.random() * 8); }
    g.fillStyle = grout; g.fillRect(0, 0, 256, 5); g.fillRect(0, 0, 5, 256);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
}

export function buildEnvironment(scene, aniso) {
  // darker wash bay so white foam and bright rugs pop
  const floorTex = tileTexture('#3c5068', '#2a3848', aniso); floorTex.repeat.set(50, 50);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.3 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  // rubber washing mat with drainage dots under the rug
  const matTex = canvasTex(64, 64, (g) => {
    g.fillStyle = '#1f2a36'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#2b3a4a'; for (const [x, y] of [[16, 16], [48, 16], [16, 48], [48, 48], [32, 32]]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
  });
  matTex.wrapS = matTex.wrapT = THREE.RepeatWrapping; matTex.anisotropy = aniso;
  const washMat = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.6 }));
  washMat.rotation.x = -Math.PI / 2; washMat.position.y = 0.0012; washMat.receiveShadow = true; scene.add(washMat);
  const matEdge = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffc400, roughness: 0.5 }));
  matEdge.rotation.x = -Math.PI / 2; matEdge.position.y = 0.0008; matEdge.receiveShadow = true; scene.add(matEdge);
  const wallTex = tileTexture('#4b6280', '#3a4d64', aniso); wallTex.repeat.set(44, 7);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(32, 5), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.4 }));
  wall.position.y = 2.5; wall.receiveShadow = true; scene.add(wall);
  const dt = canvasTex(512, 32, (g) => { g.fillStyle = '#7b858c'; g.fillRect(0, 0, 512, 32); g.fillStyle = '#2b3136'; for (let x = 6; x < 506; x += 9) g.fillRect(x, 6, 4, 20); });
  const drain = new THREE.Mesh(new THREE.BoxGeometry(6, 0.01, 0.2), new THREE.MeshStandardMaterial({ map: dt, metalness: 0.6, roughness: 0.4 }));
  drain.position.y = 0.005; drain.receiveShadow = true; scene.add(drain);
  // bucket
  const bucket = new THREE.Group(); scene.add(bucket);
  mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.42, 32, 1, true), MAT(0x3d8bff, { side: THREE.DoubleSide }), bucket, 0, 0.21, 0);
  mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 32), MAT(0x2f6fd0), bucket, 0, 0.01, 0);
  mesh(new THREE.TorusGeometry(0.25, 0.012, 8, 32, Math.PI), MAT(0x8899aa, { metalness: 0.6 }), bucket, 0, 0.42, 0).rotation.y = 0.4;
  for (let i = 0; i < 9; i++) mesh(new THREE.SphereGeometry(rand(0.06, 0.1), 16, 12), MAT(0xffffff, { roughness: 0.2 }), bucket, rand(-0.12, 0.12), 0.38 + rand(0, 0.06), rand(-0.12, 0.12));
  // wet floor sign
  const sign = new THREE.Group(); sign.rotation.y = -0.5; scene.add(sign);
  const ym = MAT(0xffc400);
  const p1 = mesh(new THREE.BoxGeometry(0.34, 0.6, 0.015), ym, sign, 0, 0.29, 0.1); p1.rotation.x = -0.28;
  mesh(new THREE.BoxGeometry(0.34, 0.6, 0.015), ym, sign, 0, 0.29, -0.1).rotation.x = 0.28;
  const lt = canvasTex(128, 128, (g) => {
    g.fillStyle = '#ffc400'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#1d2433'; g.beginPath(); g.moveTo(64, 14); g.lineTo(112, 100); g.lineTo(16, 100); g.closePath(); g.fill();
    g.fillStyle = '#ffc400'; g.beginPath(); g.moveTo(64, 30); g.lineTo(98, 92); g.lineTo(30, 92); g.closePath(); g.fill();
    g.fillStyle = '#1d2433'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.fillText('!', 64, 86);
  });
  const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshStandardMaterial({ map: lt }));
  lbl.position.set(0, 0.008, 0.0085); p1.add(lbl);
  // shelf with chemistry bottles
  const shelf = new THREE.Group(); scene.add(shelf);
  mesh(new THREE.BoxGeometry(1.4, 0.04, 0.3), MAT(0xb0bcc6, { metalness: 0.5 }), shelf, 0, 0.9, 0);
  mesh(new THREE.BoxGeometry(1.4, 0.04, 0.3), MAT(0xb0bcc6, { metalness: 0.5 }), shelf, 0, 0.45, 0);
  for (const x of [-0.68, 0.68]) mesh(new THREE.BoxGeometry(0.04, 1.0, 0.3), MAT(0x9aa6b0, { metalness: 0.5 }), shelf, x, 0.5, 0);
  const cols = [0xff4f8b, 0x3dd6ff, 0xffc400, 0x7c4dff, 0x2bd67b, 0xff7a3d];
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
    const h = rand(0.18, 0.3);
    mesh(new THREE.CylinderGeometry(0.05, 0.055, h, 16), MAT(cols[(i + r * 2) % 6], { roughness: 0.25 }), shelf, -0.55 + i * 0.22, 0.47 + r * 0.45 + h / 2, 0);
  }
  return {
    layout(W, D) {
      const back = -(D / 2 + 1.0);
      washMat.scale.set(W + 0.7, D + 0.7, 1); matTex.repeat.set((W + 0.7) * 5, (D + 0.7) * 5);
      matEdge.scale.set(W + 0.82, D + 0.82, 1);
      wall.position.z = back - 0.9; drain.position.z = back + 0.1;
      bucket.position.set(-(W / 2 + 0.6), 0, -D / 2 + 0.2);
      sign.position.set(W / 2 + 0.65, 0, -D / 2 + 0.4);
      shelf.position.set(W / 2 + 0.5, 0, back - 0.6);
    },
  };
}

// ---------------- tools ----------------
const chrome = MAT(0xd8dee4, { metalness: 0.85, roughness: 0.25 });
const dark = MAT(0x2a2f36);
function pivot(parent, x, y, z, ang) { const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.x = ang; parent.add(p); return p; }
function group(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
// accent parts (fins, wings, crowns) are recoloured per look: neon on TURBO, gold on LEGEND
let accBucket = [];
const ACC = () => { const m = MAT(0x9aa4b0, { metalness: 0.6, roughness: 0.25 }); accBucket.push(m); return m; };
const GEM = () => MAT(0xfff1a8, { emissive: 0xffb300, emissiveIntensity: 1.6, metalness: 0.3, roughness: 0.1 });

// ---------- looks unlocked by upgrading a tool (every 2 levels) ----------
export const SKINS = [
  { name: 'Базовий', css: '#8a94a3' },
  { name: 'SPORT', css: '#ff5a3c', led: 0x39ff7a },
  { name: 'PRO', css: '#2f80ff', led: 0xd8f4ff },
  { name: 'TURBO', css: '#00c8e8', led: 0x00e5ff, glow: 0x00e5ff },
  { name: 'LEGEND', css: '#ffb300', led: 0xffd54a, glow: 0xffb300 },
];
export const skinTier = l => (l >= 8 ? 4 : l >= 6 ? 3 : l >= 4 ? 2 : l >= 2 ? 1 : 0);
export const skinStart = [0, 2, 4, 6, 8];
export const SKIN_DESC = [
  'матовий робочий корпус',
  'яскрава глянцева фарба, гоночні смуги, LED',
  'металік, хром, нові деталі',
  'карбон, неон, плавники, іскристий шлейф',
  'золото, сяйво, німб і самоцвіти',
];

function skinnable(tool, { paint, rings = [], strips = [], led, extras = {}, halo }) {
  tool.paint = paint;
  for (const m of paint) {
    m.material = m.material.clone();
    m.userData.base = { color: m.material.color.getHex(), metal: m.material.metalness, rough: m.material.roughness };
  }
  tool.glow = [];
  for (const r of rings) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r.r, r.tube || 0.008, 10, 48), new THREE.MeshStandardMaterial());
    m.position.set(...r.pos); m.rotation.set(...(r.rot || [0, 0, 0])); r.parent.add(m); tool.glow.push(m);
  }
  for (const st of strips) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...st.size), new THREE.MeshStandardMaterial());
    m.position.set(...st.pos); m.rotation.set(...(st.rot || [0, 0, 0])); st.parent.add(m); tool.glow.push(m);
  }
  if (led) {
    tool.led = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    tool.led.position.set(...led.pos); led.parent.add(tool.led);
  }
  if (halo) {
    tool.halo = new THREE.Mesh(new THREE.TorusGeometry(halo.r, 0.011, 10, 48), new THREE.MeshStandardMaterial({ color: 0xffe27a, emissive: 0xffb300, emissiveIntensity: 2.2 }));
    tool.halo.position.set(...halo.pos); tool.halo.rotation.x = Math.PI / 2; tool.halo.userData.y = halo.pos[1]; halo.parent.add(tool.halo);
  }
  tool.accents = accBucket; accBucket = [];
  tool.extras = extras;
  applySkin(tool, 0);
}
const CARBON = new THREE.Color(0x161a22), DULL = new THREE.Color(0x7d848c), tmpC = new THREE.Color();
export function applySkin(tool, tier) {
  tool.skin = tier;
  for (const m of tool.paint) {
    const b = m.userData.base, mat = m.material;
    mat.emissive.setHex(0);
    if (tier === 0) { mat.color.copy(tmpC.setHex(b.color).lerp(DULL, 0.45)); mat.metalness = 0.02; mat.roughness = 0.8; }
    else if (tier === 1) { mat.color.setHex(b.color); mat.metalness = 0.15; mat.roughness = 0.18; }
    else if (tier === 2) { mat.color.setHex(b.color); mat.metalness = 0.65; mat.roughness = 0.2; }
    else if (tier === 3) { mat.color.copy(tmpC.setHex(b.color).lerp(CARBON, 0.88)); mat.metalness = 0.6; mat.roughness = 0.24; }
    else { mat.color.setHex(0xffc53d); mat.metalness = 1; mat.roughness = 0.18; mat.emissive.setHex(0x2a1800); }
  }
  const S = SKINS[tier];
  for (const g of tool.glow) {
    g.visible = tier >= 1;
    const mat = g.material;
    mat.emissive.setHex(0); mat.emissiveIntensity = 1;
    if (tier === 1) { mat.color.setHex(0xffffff); mat.metalness = 0; mat.roughness = 0.35; }
    else if (tier === 2) { mat.color.setHex(0xeef3f8); mat.metalness = 1; mat.roughness = 0.1; }
    else if (tier >= 3) { mat.color.setHex(S.glow); mat.metalness = 0; mat.roughness = 0.3; mat.emissive.setHex(S.glow); mat.emissiveIntensity = 2.4; }
  }
  for (const mat of tool.accents) {
    mat.emissive.setHex(0);
    if (tier === 3) { mat.color.setHex(0x0d1117); mat.metalness = 0.5; mat.roughness = 0.3; mat.emissive.setHex(0x00c8e8); mat.emissiveIntensity = 0.9; }
    else { mat.color.setHex(0xffc53d); mat.metalness = 1; mat.roughness = 0.2; mat.emissive.setHex(0x3a2400); mat.emissiveIntensity = 1; }
  }
  if (tool.led) {
    tool.led.visible = tier >= 1;
    if (tier >= 1) { tool.led.material.color.setHex(S.led); tool.led.material.emissive.setHex(S.led); tool.led.material.emissiveIntensity = 3; }
  }
  if (tool.halo) tool.halo.visible = tier >= 4;
  for (const k in tool.extras) for (const x of [].concat(tool.extras[k])) x.visible = tier >= +k;
}

function sprayBottle(body, head, liquid) {
  const g = new THREE.Group();
  const b = new THREE.Group(); b.position.set(0.16, 0.55, 0.34); b.rotation.set(-0.95, 0.25, 0); g.add(b);
  const bodyM = mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.28, 24), MAT(body, { transparent: true, opacity: 0.75, roughness: 0.12 }), b, 0, -0.14, 0);
  const liq = mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.18, 24), MAT(liquid, { roughness: 0.3 }), b, 0, -0.17, 0);
  mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.05, 16), MAT(0xffffff), b, 0, 0.025, 0);
  const headM = mesh(new THREE.BoxGeometry(0.07, 0.08, 0.16), MAT(head), b, 0, 0.08, -0.04);
  mesh(new THREE.BoxGeometry(0.03, 0.08, 0.025), MAT(0xffffff), b, 0, 0.02, -0.08).rotation.x = 0.3;
  const nz = mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.04, 12), MAT(0xffffff), b, 0, 0.09, -0.13); nz.rotation.x = Math.PI / 2;
  const t = { group: g, contact: false, nozzle: nz };
  const x2 = group(b); // PRO: side pressure tank + gauge
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 14), chrome, x2, 0.1, -0.12, 0);
  mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 16), MAT(0xffffff), x2, 0.1, -0.02, 0);
  const x3 = group(b); // TURBO: fins
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.006, 0.12, 0.07), ACC(), x3, s * 0.09, -0.24, 0.02).rotation.z = s * 0.25;
  const x4 = group(b); // LEGEND: glowing gem on the head
  mesh(new THREE.OctahedronGeometry(0.035), GEM(), x4, 0, 0.15, -0.04).scale.y = 1.4;
  skinnable(t, {
    paint: [bodyM, liq, headM],
    rings: [{ parent: b, pos: [0, -0.04, 0], r: 0.087, rot: [Math.PI / 2, 0, 0] }, { parent: b, pos: [0, -0.24, 0], r: 0.093, rot: [Math.PI / 2, 0, 0] }],
    led: { parent: b, pos: [0.037, 0.09, -0.06] }, extras: { 2: x2, 3: x3, 4: x4 },
    halo: { parent: b, pos: [0, 0.26, -0.03], r: 0.07 },
  });
  return t;
}
function sprayCan(colors, capCol) {
  const g = new THREE.Group();
  const b = new THREE.Group(); b.position.set(0.14, 0.48, 0.3); b.rotation.set(-0.85, 0.2, 0); g.add(b);
  const lt = canvasTex(256, 64, (gg) => {
    const grd = gg.createLinearGradient(0, 0, 256, 0);
    colors.forEach((col, i, a) => grd.addColorStop(i / (a.length - 1), col));
    gg.fillStyle = grd; gg.fillRect(0, 0, 256, 64); gg.fillStyle = 'rgba(255,255,255,.9)'; gg.fillRect(0, 26, 256, 12);
  });
  const can = mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 28), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.25, metalness: 0.3 }), b, 0, -0.12, 0);
  mesh(new THREE.CylinderGeometry(0.04, 0.065, 0.05, 28), chrome, b, 0, 0.025, 0);
  const cap = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 12), MAT(capCol), b, 0, 0.065, 0);
  const nz = mesh(new THREE.BoxGeometry(0.012, 0.012, 0.012), dark, b, 0, 0.07, -0.026);
  const t = { group: g, contact: false, nozzle: nz };
  const x2 = group(b); // PRO: pistol grip + trigger
  mesh(new THREE.BoxGeometry(0.03, 0.12, 0.03), dark, x2, 0, -0.02, 0.08);
  mesh(new THREE.BoxGeometry(0.03, 0.03, 0.09), dark, x2, 0, 0.05, 0.04);
  const x3 = group(b); // TURBO: fins
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.006, 0.1, 0.06), ACC(), x3, s * 0.072, -0.2, 0).rotation.z = s * 0.25;
  const x4 = group(b);
  mesh(new THREE.OctahedronGeometry(0.03), GEM(), x4, 0, 0.12, 0).scale.y = 1.4;
  skinnable(t, {
    paint: [can, cap],
    rings: [{ parent: b, pos: [0, -0.02, 0], r: 0.069, rot: [Math.PI / 2, 0, 0] }, { parent: b, pos: [0, -0.22, 0], r: 0.069, rot: [Math.PI / 2, 0, 0] }],
    led: { parent: b, pos: [0, 0.03, -0.055] }, extras: { 2: x2, 3: x3, 4: x4 },
    halo: { parent: b, pos: [0, 0.2, 0], r: 0.06 },
  });
  return t;
}

export function buildTools(scene) {
  const tools = {};
  { // vacuum
    const g = new THREE.Group();
    const head = mesh(new THREE.CapsuleGeometry(0.065, 0.36, 6, 18), MAT(0xff6b4a), g, 0, 0.05, 0);
    head.rotation.z = Math.PI / 2; head.scale.set(0.75, 1, 1.15);
    mesh(new THREE.BoxGeometry(0.44, 0.014, 0.06), dark, g, 0, 0.01, 0);
    for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 16), dark, g, s * 0.25, 0.03, 0.05).rotation.z = Math.PI / 2;
    const pv = pivot(g, 0, 0.08, 0.05, 0.95);
    mesh(new THREE.SphereGeometry(0.035, 16, 12), dark, pv);
    mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 12), chrome, pv, 0, 0.75, 0);
    const can = mesh(new THREE.CapsuleGeometry(0.085, 0.24, 6, 18), MAT(0xff6b4a), pv, 0, 0.72, 0.06);
    mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 18), MAT(0xffffff, { transparent: true, opacity: 0.5 }), pv, 0, 0.55, 0.06);
    mesh(new THREE.TorusGeometry(0.06, 0.017, 8, 20), dark, pv, 0, 1.52, 0).rotation.y = Math.PI / 2;
    const t = { group: g, contact: true, head };
    const x2 = group(g); // PRO: spoiler + twin exhausts
    mesh(new THREE.BoxGeometry(0.34, 0.012, 0.07), dark, x2, 0, 0.115, 0.02).rotation.x = -0.25;
    const x2b = group(pv);
    for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.16, 12), chrome, x2b, s * 0.1, 0.62, 0.12).rotation.z = s * 0.25;
    const x3 = group(g); // TURBO: side wings
    for (const s of [-1, 1]) { const w = mesh(new THREE.BoxGeometry(0.12, 0.01, 0.1), ACC(), x3, s * 0.28, 0.06, 0); w.rotation.set(0, s * 0.3, s * 0.35); }
    const x4 = group(g); // LEGEND: front bumper gem
    mesh(new THREE.OctahedronGeometry(0.03), GEM(), x4, 0, 0.08, -0.09).scale.y = 1.3;
    skinnable(t, {
      paint: [head, can],
      rings: [-0.13, 0.13].map(x => ({ parent: g, pos: [x, 0.05, 0], r: 0.074, tube: 0.009, rot: [0, Math.PI / 2, 0] })),
      led: { parent: pv, pos: [0, 0.82, 0.15] }, extras: { 2: [x2, x2b], 3: x3, 4: x4 },
      halo: { parent: g, pos: [0, 0.2, 0], r: 0.12 },
    });
    tools.vac = t;
  }
  { // scrubber
    const g = new THREE.Group();
    const spin = new THREE.Group(); spin.position.y = 0.03; g.add(spin);
    const disc = mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.045, 48), MAT(0x37a9e0, { roughness: 0.3 }), spin, 0, 0.01, 0);
    mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.018, 48), MAT(0x3a3f46, { roughness: 1 }), spin, 0, -0.02, 0);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; mesh(new THREE.BoxGeometry(0.05, 0.02, 0.03), MAT(0xffffff), spin, Math.cos(a) * 0.2, 0.04, Math.sin(a) * 0.2).rotation.y = -a; }
    const motor = mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.16, 32), MAT(0x7fd0f5, { roughness: 0.3 }), g, 0, 0.13, 0);
    mesh(new THREE.SphereGeometry(0.11, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), chrome, g, 0, 0.21, 0);
    const pv = pivot(g, 0, 0.2, 0.1, 0.85);
    mesh(new THREE.BoxGeometry(0.12, 0.08, 0.12), MAT(0xb8c2cc, { metalness: 0.5 }), pv, 0, 0.02, 0);
    mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.4, 12), chrome, pv, 0, 0.7, 0);
    const bar = mesh(new THREE.BoxGeometry(0.46, 0.04, 0.04), MAT(0x37a9e0), pv, 0, 1.4, 0);
    for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.1, 12), dark, pv, s * 0.22, 1.4, 0).rotation.z = Math.PI / 2;
    const t = { group: g, contact: true, spin, baseR: 0.27 };
    const x2 = group(spin); // PRO: bristle crown around the disc
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; const c = mesh(new THREE.ConeGeometry(0.014, 0.05, 6), dark, x2, Math.cos(a) * 0.275, 0.01, Math.sin(a) * 0.275); c.rotation.order = 'YXZ'; c.rotation.set(0, -a, -Math.PI / 2); }
    const x3 = group(g); // TURBO: exhaust fins on the motor
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; const f = mesh(new THREE.BoxGeometry(0.008, 0.12, 0.09), ACC(), x3, Math.cos(a) * 0.15, 0.15, Math.sin(a) * 0.15); f.rotation.y = -a; }
    const x4 = group(g); // LEGEND: crown on the dome
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; mesh(new THREE.ConeGeometry(0.022, 0.07, 8), ACC(), x4, Math.cos(a) * 0.07, 0.31, Math.sin(a) * 0.07); }
    mesh(new THREE.OctahedronGeometry(0.03), GEM(), x4, 0, 0.36, 0);
    skinnable(t, {
      paint: [disc, motor, bar],
      rings: [{ parent: g, pos: [0, 0.008, 0], r: 0.29, tube: 0.011, rot: [Math.PI / 2, 0, 0] }, { parent: g, pos: [0, 0.2, 0], r: 0.13, tube: 0.007, rot: [Math.PI / 2, 0, 0] }],
      led: { parent: g, pos: [0, 0.16, 0.145] }, extras: { 2: x2, 3: x3, 4: x4 },
      halo: { parent: g, pos: [0, 0.46, 0], r: 0.1 },
    });
    tools.scrub = t;
  }
  { // pressure washer
    const g = new THREE.Group();
    const pv = pivot(g, 0.05, 0.32, 0.14, 0.75);
    const nz = mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.07, 12), dark, pv);
    mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 10), chrome, pv, 0, 0.47, 0);
    const body = mesh(new THREE.BoxGeometry(0.08, 0.26, 0.11), MAT(0xffc400), pv, 0, 0.98, 0.02);
    mesh(new THREE.BoxGeometry(0.06, 0.06, 0.16), dark, pv, 0, 1.05, 0.1).rotation.x = -0.5;
    mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 16), dark, pv, 0, 0.9, 0.08).rotation.y = Math.PI / 2;
    const t = { group: g, contact: false, nozzle: nz };
    const x2 = group(pv); // PRO: side tank + second lance
    mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 16), chrome, x2, 0.065, 0.98, 0.02);
    mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.8, 8), chrome, x2, 0.025, 0.5, 0);
    const x3 = group(pv); // TURBO: fins
    for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.005, 0.14, 0.08), ACC(), x3, s * 0.045, 1.0, -0.04).rotation.y = s * 0.3;
    const x4 = group(pv); // LEGEND: nozzle crown
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; mesh(new THREE.ConeGeometry(0.008, 0.03, 6), ACC(), x4, Math.cos(a) * 0.03, 0.05, Math.sin(a) * 0.03); }
    skinnable(t, {
      paint: [body],
      rings: [0.1, 0.28].map(y => ({ parent: pv, pos: [0, y, 0], r: 0.024, tube: 0.006, rot: [Math.PI / 2, 0, 0] })),
      led: { parent: pv, pos: [0.042, 1.06, -0.02] }, extras: { 2: x2, 3: x3, 4: x4 },
      halo: { parent: pv, pos: [0, 1.2, 0], r: 0.07 },
    });
    tools.rinse = t;
  }
  { // squeegee — the head turns to face the stroke, the pole stays in the player's hand
    const g = new THREE.Group();
    const head = group(g);
    const holder = mesh(new THREE.BoxGeometry(0.76, 0.045, 0.05), MAT(0xffc400), head, 0, 0.06, 0);
    mesh(new THREE.BoxGeometry(0.74, 0.045, 0.014), MAT(0x1f2328, { roughness: 0.9 }), head, 0, 0.022, -0.012);
    mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 12), dark, head, 0, 0.09, 0.0);
    const pv = pivot(g, 0, 0.1, 0.02, 0.95);
    mesh(new THREE.SphereGeometry(0.03, 12, 10), dark, pv);
    const pole = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.45, 12), MAT(0x3d8bff, { roughness: 0.3 }), pv, 0, 0.72, 0);
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 12), dark, pv, 0, 1.4, 0);
    const wave = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.64, 4, 16), new THREE.MeshPhysicalMaterial({ color: 0xa8dcff, transparent: true, opacity: 0.78, roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }));
    wave.rotation.z = Math.PI / 2; wave.position.set(0, 0.005, -0.045); wave.scale.set(0.01, 1, 0.01); head.add(wave);
    const t = { group: g, contact: true, baseRX: 0.38, wave, head, yaw: 0 };
    const x2 = group(head); // PRO: second rubber blade
    mesh(new THREE.BoxGeometry(0.74, 0.045, 0.014), MAT(0x1f2328, { roughness: 0.9 }), x2, 0, 0.022, 0.016);
    const x3 = group(head); // TURBO: wing tips
    for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.08, 0.05, 0.07), ACC(), x3, s * 0.41, 0.055, 0).rotation.y = s * 0.4;
    const x4 = group(head); // LEGEND: gems on the ends
    for (const s of [-1, 1]) mesh(new THREE.OctahedronGeometry(0.025), GEM(), x4, s * 0.43, 0.11, 0);
    skinnable(t, {
      paint: [holder, pole],
      strips: [{ parent: head, pos: [0, 0.084, -0.02], size: [0.72, 0.008, 0.01] }],
      led: { parent: head, pos: [0.06, 0.09, 0.03] }, extras: { 2: x2, 3: x3, 4: x4 },
      halo: { parent: head, pos: [0, 0.2, 0], r: 0.09 },
    });
    tools.squeegee = t;
  }
  { // scraper (putty knife)
    const g = new THREE.Group();
    const k = new THREE.Group(); k.position.set(0, 0.02, 0.02); k.rotation.x = 0.55; g.add(k);
    const blade = mesh(new THREE.BoxGeometry(0.16, 0.004, 0.12), MAT(0xe8edf2, { metalness: 0.9, roughness: 0.2 }), k, 0, 0, -0.02);
    mesh(new THREE.BoxGeometry(0.06, 0.02, 0.06), chrome, k, 0, 0.005, 0.06);
    const handle = mesh(new THREE.CapsuleGeometry(0.03, 0.2, 6, 12), MAT(0xff4f8b, { roughness: 0.35 }), k, 0, 0.01, 0.22);
    handle.rotation.x = Math.PI / 2;
    const t = { group: g, contact: true };
    const x2 = group(k); // PRO: serrated edge
    for (let i = 0; i < 7; i++) mesh(new THREE.ConeGeometry(0.008, 0.02, 4), chrome, x2, -0.07 + i * 0.0233, 0, -0.088).rotation.x = -Math.PI / 2;
    const x3 = group(k); // TURBO: hand guard
    mesh(new THREE.TorusGeometry(0.045, 0.008, 8, 24), ACC(), x3, 0, 0.01, 0.1);
    const x4 = group(k);
    mesh(new THREE.OctahedronGeometry(0.025), GEM(), x4, 0, 0.04, 0.33);
    skinnable(t, {
      paint: [handle, blade],
      strips: [{ parent: k, pos: [0, 0.004, -0.078], size: [0.16, 0.004, 0.008] }],
      led: { parent: k, pos: [0, 0.042, 0.16] }, extras: { 2: x2, 3: x3, 4: x4 },
      halo: { parent: g, pos: [0, 0.2, 0.1], r: 0.06 },
    });
    tools.scraper = t;
  }
  tools.foam = sprayBottle(0x9be7ff, 0xffffff, 0xff7ab8);
  tools.degrease = sprayBottle(0xffe2a0, 0xff8a00, 0xffb21f);
  tools.oxy = sprayBottle(0xe6d8ff, 0x7c4dff, 0xb388ff);
  tools.anti = sprayBottle(0xd6ffe2, 0x16a34a, 0x4ade80);
  tools.freeze = sprayCan(['#e6fbff', '#7fd8ff', '#2f9bff', '#e6fbff'], 0x9fe6ff);
  tools.color = sprayCan(['#ff3b3b', '#ffa51f', '#ffe11f', '#3bdc5a', '#2ea8ff', '#8a4dff', '#ff3b9d', '#ff3b3b'], 0xffffff);
  for (const k in tools) { tools[k].group.visible = false; tools[k].hover = 0.1; scene.add(tools[k].group); }
  return tools;
}

// rectangular outline (squeegee footprint indicator)
export function rectFrame() {
  const shape = new THREE.Shape(); shape.moveTo(-1, -1); shape.lineTo(1, -1); shape.lineTo(1, 1); shape.lineTo(-1, 1); shape.closePath();
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 3;
  const g = new THREE.Group(); g.add(m); g.plate = m;
  return g;
}

// debris & gum
export const DEB = {
  crumb: { geo: new THREE.DodecahedronGeometry(0.022, 0), mats: [MAT(0x8a5a2b, { roughness: 0.9 }), MAT(0xb07a3a, { roughness: 0.9 })] },
  leaf: { geo: new THREE.SphereGeometry(0.045, 10, 6), mats: [MAT(0xe07b22), MAT(0x9fb83a), MAT(0x7a4a1c)] },
  paper: { geo: new THREE.IcosahedronGeometry(0.03, 0), mats: [MAT(0xf2f2ee, { roughness: 0.9 })] },
  wrapper: { geo: new THREE.BoxGeometry(0.06, 0.006, 0.035), mats: [MAT(0xff3d7f, { metalness: 0.5, roughness: 0.3 }), MAT(0x3dd6ff, { metalness: 0.5, roughness: 0.3 })] },
  coin: { geo: new THREE.CylinderGeometry(0.032, 0.032, 0.007, 24), mats: [MAT(0xffc21a, { metalness: 0.85, roughness: 0.25, emissive: 0x442800 })] },
};
export const gumGeo = new THREE.SphereGeometry(1, 20, 14);
