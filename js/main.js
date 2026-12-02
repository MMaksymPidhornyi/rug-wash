import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clamp, lerp, rand, rng } from './util.js';
import {
  DIRT, DIRT_ORDER, REMOVERS, TOOLS, TOOL_ORDER, TIERS, TOOL_UP_MAX, toolUpCost, toolPowerMul, toolRadiusMul,
  rugSize, INTRO, levelPlan, levelPay, parTime, SETS,
} from './content.js';
import { rugLook, drawRug, STYLE_NAMES, PALETTES, RARE_PALETTES, RECT_STYLES } from './patterns.js';
import { Rug, rugMat, U, TOP } from './rug.js';
import { TEX, initParticles, spawn, updateParticles, count, sprayTo, initAudio, setMuted, toolSound, sfx,
  setGround, initDecals, spawnDecal, clearDecals, updateDecals } from './fx.js';
import { buildEnvironment, buildTools, MAT, mesh, DEB, gumGeo, applySkin, skinTier, SKINS, skinStart, SKIN_DESC, rectFrame } from './models.js';

const $ = id => document.getElementById(id);

// ================= save =================
const SAVE_KEY = 'rugwash2';
export const VERSION = '1.0.0';
const state = { level: 1, money: 0, muted: true, vibro: true, tutorialDone: false, toolLv: {}, inv: {}, tier: {}, seen: {}, stars: {}, collection: {}, sets: {} };
try { Object.assign(state, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { /* private mode */ }
const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } };
const lv = id => state.toolLv[id] || 0;
const inv = id => (state.inv[id] ||= [0, 0, 0]);
const unlocked = id => TOOLS[id].unlock <= state.level;
function tierOf(id) {
  if (TOOLS[id].kind !== 'chem') return 0;
  const t = state.tier[id] || 0;
  return t > 0 && inv(id)[t] <= 0 ? 0 : t;
}

// ================= renderer / scene =================
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
catch (e) { window.__fail?.('Твій браузер або відеокарта не підтримують WebGL, тому гра не може запуститися.'); throw e; }
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); window.__fail?.('Графіка зависла (WebGL-контекст втрачено). Перезавантаж сторінку.'); });
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isTouch = matchMedia('(pointer: coarse)').matches;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouch ? 1.75 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const aniso = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x26364a);
scene.fog = new THREE.Fog(0x26364a, 9, 20);
const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 80);
// soft studio reflections: makes chrome/gold tools, wet rug and oil actually shine
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
scene.add(new THREE.HemisphereLight(0xffffff, 0x6f86a0, 1.15));
const sun = new THREE.DirectionalLight(0xfff6ea, 2.0);
sun.position.set(2.5, 6, 3.2); sun.castShadow = true;
sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(sun);

const env = buildEnvironment(scene, aniso);
const tools = buildTools(scene);
initParticles(scene);
initDecals(scene);
setGround((x, z) => (rug && rug.onRug(x, z) ? TOP : 0));
const rectRing = rectFrame(); rectRing.visible = false; scene.add(rectRing);
function applyAllSkins() { for (const id in tools) applySkin(tools[id], skinTier(lv(id))); }
applyAllSkins();
let carried = 0, carriedMurk = 0, idleT = 0;
const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 56), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }));
ring.rotation.x = -Math.PI / 2; ring.renderOrder = 3; scene.add(ring);
const rugGroup = new THREE.Group(); scene.add(rugGroup);
const fringeMat = MAT(0x6b5232, { roughness: 0.9 });

const camBase = new THREE.Vector3(), camTarget = new THREE.Vector3();
// the rug is framed inside the free area between the top HUD and the bottom toolbar
function freeArea() {
  const H = innerHeight;
  let top = 0, bot = H;
  for (const id of ['prog', 'order', 'tasks']) {
    const el = $(id); if (!el || !el.offsetParent) continue;
    const r = el.getBoundingClientRect();
    if (id === 'tasks' && innerWidth > 820) continue; // on desktop the checklist is a side panel
    if (r.top < H * 0.45) top = Math.max(top, r.bottom);
  }
  const tb = $('toolbar').getBoundingClientRect(), hint = $('hint').getBoundingClientRect();
  bot = Math.min(tb.top, hint.height ? hint.top : tb.top);
  top = Math.min(top + 6, H * 0.45); bot = Math.max(bot - 4, top + H * 0.3);
  return { top, bot };
}
function fitCamera() {
  const w = innerWidth, h = innerHeight, a = w / h, W = rug ? rug.W : 2, D = rug ? rug.D : 3;
  renderer.setSize(w, h);
  camera.aspect = a;
  document.documentElement.style.setProperty('--hudb', $('prog').getBoundingClientRect().bottom + 'px');
  const { top, bot } = freeArea();
  const f = (bot - top) / h;
  const dist = Math.max((1.62 * D + 0.35) / f, (1.95 * W + 0.3) / a);
  const el = THREE.MathUtils.degToRad(57);
  camTarget.set(0, 0, 0.02 * D);
  camBase.set(0, Math.sin(el) * dist, camTarget.z + Math.cos(el) * dist);
  camera.position.copy(camBase); camera.lookAt(camTarget);
  // shift the image so the rug sits in the middle of the free area
  camera.setViewOffset(w, h, 0, -((top + bot) / 2 - h / 2), w, h);
  camera.updateProjectionMatrix();
  scene.fog.near = dist * 1.7; scene.fog.far = dist * 3.8;
  document.documentElement.style.setProperty('--tbh', $('toolbar').offsetHeight + 'px');
}
addEventListener('resize', () => requestAnimationFrame(fitCamera));

// ================= level =================
let rug = null, look = null, plan = null, pay = 0, par = 0;
let sel = 'vac', playing = false, paused = false, levelDone = false;
let mistakes = 0, levelTime = 0, gameTime = 0, lastUse = -9, levelEarn = 0, oxyStrength = 1;
let peak = {}, initTotal = 1, doneShown = {}, snaps = {}, metricT = 0, shineT = -1, toolPop = 1, shakeT = 0;
const introQueue = [];

let doneTimer = 0;
function startLevel() {
  clearTimeout(doneTimer); clearDecals(); carried = 0;
  if (rug) {
    rugGroup.clear(); rug.dispose();
    for (const d of rug.debris) d.mesh.removeFromParent();
    for (const b of rug.gumBlobs) b.mesh.removeFromParent();
  }
  rugGroup.rotation.set(0, 0, 0);
  const L = state.level;
  look = rugLook(L);
  const r = rng(L * 31 + 1);
  plan = levelPlan(L, r);
  const { W, D } = rugSize(L, look.round);
  const tex = new THREE.CanvasTexture(drawRug(look));
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = aniso;
  rug = new Rug({ W, D, round: look.round, tex });
  rug.baseDirt(L, plan.dirt);
  const k = 0.75 + 0.25 * W / 2;
  for (let i = 0; i < plan.oil; i++) { const [x, z] = rug.randomPoint(0.3); rug.splat('oil', x, z, rand(0.1, 0.17) * k, 1, 3); }
  for (let i = 0; i < plan.wine; i++) { const [x, z] = rug.randomPoint(0.3); rug.splat('wine', x, z, rand(0.09, 0.15) * k, 1, 7); }
  for (let i = 0; i < plan.gum; i++) spawnGum(...rug.randomPoint(0.15));
  for (let i = 0; i < plan.mold; i++) { const [x, z] = rug.randomPoint(0.3); rug.splat('mold', x, z, rand(0.08, 0.13) * k, 1, 6); }
  spawnDebris();
  rug.measure();
  rug.init = { ...rug.area };
  peak = {}; for (const t of DIRT_ORDER) peak[t] = rug.area[t];
  initTotal = DIRT_ORDER.filter(t => !DIRT[t].process).reduce((s, t) => s + rug.area[t], 0);
  doneShown = {}; snaps = {};

  // meshes
  const geo = new THREE.PlaneGeometry(W, D); geo.rotateX(-Math.PI / 2);
  const top = new THREE.Mesh(geo, rugMat); top.position.y = TOP; top.receiveShadow = true; rugGroup.add(top);
  const slabMat = MAT(new THREE.Color(look.palette.ink), { roughness: 1 });
  const slab = look.round
    ? new THREE.Mesh(new THREE.CylinderGeometry(W / 2 - 0.004, W / 2, TOP - 0.002, 96), slabMat)
    : new THREE.Mesh(new THREE.BoxGeometry(W - 0.004, TOP - 0.002, D - 0.004), slabMat);
  slab.position.y = (TOP - 0.002) / 2; slab.castShadow = slab.receiveShadow = true; rugGroup.add(slab);
  if (!look.round) {
    const per = Math.round(W / 0.022), fr = new THREE.InstancedMesh(new THREE.BoxGeometry(0.009, 0.005, 0.1), fringeMat, per * 2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    let n = 0;
    for (const s of [-1, 1]) for (let i = 0; i < per; i++) {
      const len = rand(0.8, 1.15); e.set(0, rand(-0.18, 0.18), 0); q.setFromEuler(e);
      m.compose(new THREE.Vector3(-W / 2 + (i + 0.5) * W / per, 0.006, s * (D / 2 + 0.05 * len)), q, new THREE.Vector3(1, 1, len));
      fr.setMatrixAt(n++, m);
    }
    fr.castShadow = true; rugGroup.add(fr);
  }
  rug.bindUniforms(); U.uRare.value = look.rare ? 1 : 0; U.uShine.value = -1;
  rugMat.map = tex; rugMat.needsUpdate = true;
  fringeMat.color.set(0x6b5232);
  env.layout(W, D);
  const sb = Math.max(W, D) / 2 + 1.3;
  Object.assign(sun.shadow.camera, { left: -sb, right: sb, top: sb, bottom: -sb, near: 1, far: 18 }); sun.shadow.camera.updateProjectionMatrix();
  requestAnimationFrame(fitCamera);

  pay = levelPay(L, plan, look.rare, rug.totalArea);
  par = parTime(rug.totalArea, plan);
  mistakes = 0; levelTime = 0; levelDone = false; levelEarn = 0; shineT = -1;
  target.set(0, TOP, D * 0.3); contact.copy(target);
  ring.visible = true;
  $('order').innerHTML = `Замовлення №${L} · ${W.toFixed(1)}×${D.toFixed(1)} м${look.rare ? ' <span class="rare">✨ рідкісний ×2</span>' : ''}<small>${STYLE_NAMES[look.style]} · «${look.palette.name}» · оплата $${pay}</small>`;
  buildToolbar();
  selectTool(recommend() || 'vac', true);
  metricT = 0;
  for (const t of ['oil', 'wine', 'gum', 'mold']) if (plan[t] > 0 && !state.seen[t]) introQueue.push(t);
  if (playing) nextIntro();
}

function spawnDebris() {
  const types = ['crumb', 'crumb', 'crumb', 'leaf', 'leaf', 'paper', 'wrapper'];
  const n = Math.round(plan.debris * rug.totalArea / 6);
  for (let k = 0; k < n + plan.coins; k++) {
    const type = k < plan.coins ? 'coin' : types[Math.floor(Math.random() * types.length)], T = DEB[type];
    const [x, z] = rug.randomPoint(0.08);
    const m = mesh(T.geo, T.mats[Math.floor(Math.random() * T.mats.length)], scene, x, TOP + 0.012, z);
    if (type === 'leaf') m.scale.set(1, 0.18, 0.55);
    if (type === 'crumb') m.scale.setScalar(rand(0.7, 1.3));
    m.rotation.set(type === 'coin' ? rand(-0.1, 0.1) : rand(0, 6), rand(0, 6), type === 'coin' ? rand(-0.1, 0.1) : 0);
    rug.debris.push({ mesh: m, coin: type === 'coin', suck: false, speed: 0 });
  }
}
const GUM_PINK = new THREE.Color(0xff5fa2), GUM_ICE = new THREE.Color(0xbfeaff);
function spawnGum(x, z) {
  const r = rand(0.035, 0.055);
  const mat = new THREE.MeshPhysicalMaterial({ color: GUM_PINK, roughness: 0.35, clearcoat: 0.7 });
  const m = new THREE.Mesh(gumGeo, mat);
  m.scale.set(r, r * 0.45, r * rand(0.8, 1.1)); m.position.set(x, TOP + r * 0.2, z); m.rotation.y = rand(0, 6);
  m.castShadow = true; scene.add(m);
  rug.forCells(x, z, r * 1.35, r * 1.35, (i) => { rug.gum[i] = 1; });
  rug.gumBlobs.push({ mesh: m, x, z, r, frozen: 0, stretch: 0 });
}
function popGum(b) {
  b.mesh.removeFromParent();
  rug.gumBlobs.splice(rug.gumBlobs.indexOf(b), 1);
  rug.forCells(b.x, b.z, b.r * 1.6, b.r * 1.6, (i) => { rug.gum[i] = 0; rug.frozen[i] = 0; });
  for (let k = 0; k < 18; k++) spawn({ pos: new THREE.Vector3(b.x, TOP + 0.03, b.z), vel: new THREE.Vector3(rand(-1, 1), rand(0.8, 2), rand(-1, 1)), g: 6, drag: 0.5,
    life: rand(0.5, 0.9), size: rand(0.025, 0.05), tex: TEX.shard, kind: 3, rot: rand(0, 6), color: k % 3 ? 0xbfeaff : 0xff8cc0, floor: true });
  sfx.crack(); floatText(b.mesh.position, '💥');
}

// ================= recommendations =================
function recommend() {
  const A = rug.area, has = id => unlocked(id);
  // stop the mould spreading before anything else
  if (A.moldLive > 0.002 && has('anti')) return 'anti';
  if (A.dust > 0 || rug.debris.length) return 'vac';
  if ((A.gum > 0 || rug.gumBlobs.length) && has('freeze'))
    return (A.gumWarm > 0.002 || rug.gumBlobs.some(b => b.frozen < 0.95)) ? 'freeze' : 'scraper';
  if (A.oil > 0 && has('degrease')) return 'degrease';
  if (A.wineRaw > 0.002 && has('oxy')) return 'oxy';
  if (A.grime > 0) return A.grimeDry > 0.12 * A.grime + 0.01 ? 'foam' : 'scrub';
  if (A.mold > 0) return 'scrub';
  if (A.wine > 0) return null; // oxy is still working
  if (A.emul > 0 || A.lift > 0 || A.foam > 0) return 'rinse';
  if (A.water > 0) return 'squeegee';
  if (A.fade > 0) return 'color';
  return null;
}

// ================= UI =================
function fmtArea(a) { if (a <= 0) return '0 м²'; return a >= 0.1 ? a.toFixed(2) + ' м²' : Math.max(1, Math.round(a * 10000)) + ' см²'; }
function toast(txt, kind = '') {
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.innerHTML = txt;
  $('toasts').appendChild(t); setTimeout(() => t.classList.add('out'), 1500); setTimeout(() => t.remove(), 1900);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
}
function floatText(pos, txt) {
  const v = pos.clone().project(camera), d = document.createElement('div');
  d.className = 'float'; d.textContent = txt;
  d.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'; d.style.top = ((1 - v.y) / 2 * innerHeight) + 'px';
  document.body.appendChild(d); setTimeout(() => d.remove(), 1000);
}
let shownMoney = state.money;
function bumpMoney() {
  const from = shownMoney, to = state.money, t0 = performance.now();
  shownMoney = to;
  const els = [$('moneyVal'), $('shopMoney')];
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 650), v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    for (const el of els) if (el) el.textContent = v;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  if (to > from) { const m = $('money'); m.classList.remove('pulse'); void m.offsetWidth; m.classList.add('pulse'); }
}
function addMoney(n, pos) { state.money += n; levelEarn += n; bumpMoney(); if (pos) floatText(pos, `+$${n}`); }
const cool = {};
function mistake(key, msg) {
  if (gameTime - (cool[key] ?? -9) < 2.5) return;
  cool[key] = gameTime; mistakes++; if (!reduceMotion) shakeT = 0.25;
  if (state.vibro && navigator.vibrate) navigator.vibrate(70);
  toast('❌ ' + msg, 'bad'); sfx.oops();
}
function warn(key, msg) {
  if (gameTime - (cool[key] ?? -9) < 3) return;
  cool[key] = gameTime; toast('⚠️ ' + msg, 'warn');
}

function buildToolbar() {
  const el = $('toolbar'); el.innerHTML = '';
  TOOL_ORDER.filter(unlocked).forEach((id, n) => {
    const T = TOOLS[id], b = document.createElement('button');
    b.className = 'tool'; b.dataset.id = id;
    b.innerHTML = `<span class="ic">${T.icon}</span><span class="nm">${T.name}</span><span class="lv"></span><span class="tier"></span><span class="key">${(n + 1) % 10}</span>`;
    b.onclick = () => {
      if (sel === id && T.kind === 'chem') cycleTier(id); else selectTool(id);
    };
    el.appendChild(b);
  });
  // tease the next tool that will unlock
  const next = TOOL_ORDER.filter(id => !unlocked(id)).sort((a, b) => TOOLS[a].unlock - TOOLS[b].unlock)[0];
  if (next) {
    const T = TOOLS[next], b = document.createElement('button');
    b.className = 'tool locked'; b.dataset.locked = '1'; b.setAttribute('aria-label', `${T.name}: відкриється на замовленні №${T.unlock}`);
    b.innerHTML = `<span class="ic">${T.icon}</span><span class="lockb"><svg class="i"><use href="#i-lock"/></svg></span><span class="nm">з №${T.unlock}</span>`;
    b.onclick = () => toast(`${T.icon} ${T.name} відкриється на замовленні №${T.unlock}`);
    el.appendChild(b);
  }
  refreshToolbar();
}
function refreshToolbar() {
  const rec = rug ? recommend() : null;
  for (const b of $('toolbar').children) {
    if (b.dataset.locked) continue;
    const id = b.dataset.id, T = TOOLS[id];
    b.classList.toggle('sel', id === sel); b.classList.toggle('rec', id === rec && id !== sel);
    b.querySelector('.lv').textContent = lv(id) ? 'рів.' + (lv(id) + 1) : '';
    const sk = skinTier(lv(id)); b.dataset.skin = sk; b.title = `${T.name} · вигляд ${SKINS[sk].name}`;
    const tEl = b.querySelector('.tier');
    if (T.kind === 'chem') {
      const t = tierOf(id), tr = TIERS[t];
      tEl.textContent = tr.name + (t ? ` ${Math.ceil(inv(id)[t])}с` : '');
      tEl.style.background = tr.color; tEl.style.display = '';
    } else tEl.style.display = 'none';
  }
}
function cycleTier(id) {
  const a = inv(id); let t = state.tier[id] || 0;
  for (let k = 0; k < 3; k++) { t = (t + 1) % 3; if (t === 0 || a[t] > 0) break; }
  if (t === (state.tier[id] || 0) && t === 0) { toast(`Немає PRO/ULTRA ${TOOLS[id].name} — купи в 🛒 магазині`, 'warn'); return; }
  state.tier[id] = t; save(); sfx.click(); refreshToolbar();
  toast(`${TOOLS[id].icon} ${TIERS[t].name}: сила ×${TIERS[t].power}`);
}
function selectTool(id, silent) {
  if (!unlocked(id)) return;
  if (sel !== id) { if (tools[sel]) tools[sel].group.visible = false; toolSound(sel, false); }
  sel = id; tools[id].group.visible = !levelDone; toolPop = 0; tools[id].hover = 0.3;
  if (!silent) sfx.click();
  refreshToolbar(); updateHint();
}
function updateHint() {
  const rec = recommend();
  const T = TOOLS[sel];
  let h = `${T.icon} ${T.tip}`;
  if (rec && rec !== sel) h += ` · <b>Далі краще: ${TOOLS[rec].icon} ${TOOLS[rec].name}</b>`;
  else if (!rec && rug.area.wine > 0) h = '⚗️ Плямовивідник працює — зачекай кілька секунд…';
  $('hint').innerHTML = h;
}
function renderTasks() {
  const rows = DIRT_ORDER.filter(t => peak[t] > 0).map(t => {
    const a = rug.area[t], D = DIRT[t], done = a <= 0;
    const how = D.how.map(id => TOOLS[id].icon).join('→');
    const grow = t === 'mold' && rug.area.moldLive > 0 ? ' <i class="grow">↑ росте</i>' : '';
    return `<div class="task ${done ? 'done' : ''} ${D.process ? 'proc' : ''}"><span class="ti">${D.icon}</span><span class="tn">${D.name}${grow}</span><span class="ta">${done ? '✓' : fmtArea(a)}</span><span class="th">${how}</span></div>`;
  });
  if (rug.debris.length) rows.unshift(`<div class="task"><span class="ti">🗑️</span><span class="tn">Сміття</span><span class="ta">${rug.debris.length} шт</span><span class="th">🌪️</span></div>`);
  if (rug.gumBlobs.length) rows.unshift(`<div class="task"><span class="ti">🍬</span><span class="tn">Шматки жуйки</span><span class="ta">${rug.gumBlobs.length} шт</span><span class="th">🧊→🔪</span></div>`);
  $('tasks').innerHTML = rows.join('');
}
function renderProgress() {
  const rem = DIRT_ORDER.filter(t => !DIRT[t].process).reduce((s, t) => s + rug.area[t], 0);
  const p = levelDone ? 1 : clamp(1 - rem / initTotal, 0, 1);
  $('pct').textContent = Math.floor(p * 100) + '%';
  $('bar').style.width = (p * 100) + '%';
  $('remain').textContent = levelDone ? 'Килим чистий!' : `залишилось ${fmtArea(rem)} бруду (сума всіх шарів) · килим ${fmtArea(rug.totalArea)}`;
  fringeMat.color.lerpColors(new THREE.Color(0x6b5232), new THREE.Color(0xf3ead2), p);
}

// ---- overlays ----
const SCREENS = ['start', 'menu', 'help', 'intro', 'done', 'shop', 'collection', 'viewer', 'confirm'];
const isOpen = id => !$(id).classList.contains('hidden');
function syncOverlay() {
  paused = SCREENS.some(isOpen);
  document.body.classList.toggle('menu-open', isOpen('start'));
}
function show(id) { $(id).classList.remove('hidden'); down = false; toolSound(sel, false); syncOverlay(); }
function hide(id) {
  if (!isOpen(id)) return;
  $(id).classList.add('hidden'); syncOverlay();
  if (id === 'shop') refreshToolbar();
}
// close buttons, backdrop clicks and Esc for closable screens
document.addEventListener('click', (e) => { const b = e.target.closest('[data-close]'); if (b) { sfx.click(); hide(b.dataset.close); } });
for (const id of SCREENS) {
  const el = $(id);
  if (el.hasAttribute('data-closable')) el.addEventListener('click', (e) => { if (e.target === el) hide(id); });
}
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' && e.key !== 'p' && e.key !== 'P') return;
  const top = [...SCREENS].reverse().find(id => isOpen(id) && $(id).hasAttribute('data-closable'));
  if (top) { hide(top); return; }
  if (playing && !paused && !levelDone) openMenu();
});
function confirmBox(title, text, yesLabel, onYes) {
  $('confirmTitle').textContent = title; $('confirmText').textContent = text; $('confirmYes').textContent = yesLabel;
  $('confirmYes').onclick = () => { hide('confirm'); onYes(); };
  show('confirm');
}
$('confirmNo').onclick = () => hide('confirm');

// ---- title screen, pause menu, help ----
function showStart() {
  const cont = state.level > 1;
  $('playLabel').textContent = cont ? 'Продовжити' : 'Грати';
  $('playSub').textContent = cont ? `Замовлення №${state.level}` : '';
  $('ver').textContent = `v${VERSION}`;
  playing = false;
  show('start');
}
function setSwitch(id, on) { $(id).setAttribute('aria-checked', on ? 'true' : 'false'); }
function openMenu() {
  setSwitch('optSound', !state.muted); setSwitch('optVibro', state.vibro);
  $('optVibroRow').classList.toggle('hidden', !(isTouch && navigator.vibrate));
  const inGame = playing && !isOpen('start');
  $('menuTitle').textContent = inGame ? 'Пауза' : 'Налаштування';
  for (const id of ['resume', 'optRestart', 'optHome']) $(id).classList.toggle('hidden', !inGame);
  $('menuFoot').textContent = `Килимна Мийка v${VERSION} · замовлення №${state.level}`;
  show('menu');
}
function openHelp() {
  const rows = DIRT_ORDER.filter(t => !DIRT[t].derived).map(t => {
    const D = DIRT[t], steps = D.how.map(id => `${TOOLS[id].icon} ${TOOLS[id].name}`).join(' → ');
    const from = { oil: 2, wine: 4, gum: 6, mold: 8 }[t];
    return `<tr><td>${D.icon} ${D.name}${from && from > state.level ? ` <small style="color:#a3acb8">з №${from}</small>` : ''}</td><td class="steps">${steps}</td></tr>`;
  }).join('');
  $('helpBody').innerHTML = `<p style="color:#6b7686;font-size:15px">Затисни мишку або палець і веди інструментом по килиму. Кожен шар бруду має свій інструмент і свій порядок.</p>
    <table class="howto">${rows}</table>
    <div class="tips">
      <div>🔵 Наступний правильний інструмент пульсує на панелі.</div>
      <div>❌ Неправильний порядок розмазує плями й забирає зірку.</div>
      <div>⭐ Зірки: чисто · без помилок · вклався в час. Більше зірок — більша оплата.</div>
      <div>🛒 Килими ростуть — прокачуй інструменти в магазині.</div>
      <div>⌨️ На ПК: клавіші 1–0 обирають інструмент, Esc — пауза.</div>
    </div>`;
  show('help');
}
$('menuBtn').onclick = () => { sfx.click(); openMenu(); };
$('resume').onclick = () => hide('menu');
$('optSound').onclick = () => {
  state.muted = !state.muted; save(); initAudio(state.muted); setMuted(state.muted); setSwitch('optSound', !state.muted);
  if (!state.muted) sfx.click();
};
$('optVibro').onclick = () => { state.vibro = !state.vibro; save(); setSwitch('optVibro', state.vibro); if (state.vibro) navigator.vibrate?.(40); };
$('optHelp').onclick = () => openHelp();
$('optRestart').onclick = () => confirmBox('Почати заново?', 'Цей килим знову стане брудним. Гроші й прокачка залишаться.', 'Почати заново', () => { hide('menu'); startLevel(); });
$('optHome').onclick = () => { hide('menu'); showStart(); };
$('optReset').onclick = () => confirmBox('Скинути весь прогрес?', 'Гроші, прокачка, колекція і рівень зникнуть назавжди.', 'Скинути', () => {
  try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem('rugwash2-thumbs'); } catch (e) { /* ignore */ }
  location.reload();
});
$('startCol').onclick = () => openCollection();
$('startShop').onclick = () => openShop();
$('startHelp').onclick = () => openHelp();
$('startSettings').onclick = () => openMenu();

// ---- first-run coach mark ----
function showCoach() {
  if (state.tutorialDone || state.level > 1) return;
  const b = rugScreenRect(), c = $('coach');
  c.style.left = ((b.x0 + b.x1) / 2 - 32) + 'px'; c.style.top = ((b.y0 + b.y1) / 2 - 32) + 'px';
  c.classList.remove('hidden');
}
function hideCoach() {
  if ($('coach').classList.contains('hidden')) return;
  $('coach').classList.add('hidden');
  state.tutorialDone = true; save();
}
function rugScreenRect() {
  const pts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => new THREE.Vector3(sx * rug.W / 2, TOP, sz * rug.D / 2).project(camera));
  const xs = pts.map(p => (p.x + 1) / 2 * innerWidth), ys = pts.map(p => (1 - p.y) / 2 * innerHeight);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), farX0: Math.min(xs[0], xs[1]), farX1: Math.max(xs[0], xs[1]) };
}

// pause when the tab is hidden
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { down = false; toolSound(sel, false); if (playing && !paused && !levelDone) openMenu(); }
});
function nextIntro() {
  const t = introQueue.shift();
  if (!t) return;
  const I = INTRO[t];
  $('introTitle').textContent = `${DIRT[t].icon} ${I.title}`;
  $('introText').innerHTML = I.text;
  $('introTools').innerHTML = DIRT[t].how.map(id => `<span>${TOOLS[id].icon}<small>${TOOLS[id].name}</small></span>`).join('<b>→</b>');
  state.seen[t] = true; save();
  show('intro');
}
$('introOk').onclick = () => { hide('intro'); sfx.click(); nextIntro(); };
$('play').onclick = () => {
  initAudio(state.muted); hide('start'); playing = true; sfx.click();
  nextIntro(); if (!introQueue.length && !isOpen('intro')) setTimeout(showCoach, 350);
};
$('shopBtn').onclick = () => openShop();
$('colBtn').onclick = () => openCollection();
$('doneCol').onclick = () => openCollection();
$('colClose').onclick = () => hide('collection');
$('viewer').onclick = () => hide('viewer');
$('shopClose').onclick = () => hide('shop');
$('doneShop').onclick = () => openShop();
$('next').onclick = () => { sfx.click(); hide('done'); state.level++; save(); startLevel(); };

// ---- 3D previews of tool looks for the shop ----
let thumbR = null;
const thumbScene = new THREE.Scene(), thumbCam = new THREE.PerspectiveCamera(32, 1, 0.01, 30), thumbCache = {};
function toolThumb(id, tier) {
  const key = id + ':' + tier;
  if (thumbCache[key]) return thumbCache[key];
  if (!thumbR) {
    thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbR.setPixelRatio(1); thumbR.setSize(160, 160);
    thumbR.outputColorSpace = THREE.SRGBColorSpace; thumbR.toneMapping = THREE.NeutralToneMapping;
    thumbScene.environment = new THREE.PMREMGenerator(thumbR).fromScene(new RoomEnvironment(), 0.04).texture;
    thumbScene.add(new THREE.HemisphereLight(0xffffff, 0x8aa0b8, 1.2));
    const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(2, 4, 3); thumbScene.add(d);
  }
  const t = tools[id], g = t.group, parent = g.parent;
  const saved = { vis: g.visible, pos: g.position.clone(), rot: g.rotation.clone(), scale: g.scale.clone(), skin: t.skin, yaw: t.head ? t.head.rotation.y : 0 };
  thumbScene.add(g); g.visible = true; g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.setScalar(1);
  if (t.head) t.head.rotation.y = 0;
  if (t.wave) t.wave.visible = false;
  applySkin(t, tier);
  g.updateMatrixWorld(true);
  const FRAME = { vac: [0, 0.1, 0.08, 0.78], scrub: [0, 0.14, 0.04, 0.95], squeegee: [0, 0.08, 0.06, 0.95], scraper: [0, 0.04, 0.12, 0.5] };
  const fr = FRAME[id], focus = new THREE.Vector3(), dist = fr ? fr[3] : id === 'rinse' ? 1.3 : 0.62;
  if (fr) focus.set(fr[0], fr[1], fr[2]);
  else if (id === 'rinse') t.nozzle.parent.localToWorld(focus.set(0, 0.55, 0));
  else t.nozzle.parent.getWorldPosition(focus).add(new THREE.Vector3(0, -0.08, 0));
  thumbCam.position.copy(focus).add(new THREE.Vector3(0.75, 0.62, 1).normalize().multiplyScalar(dist));
  thumbCam.lookAt(focus);
  thumbR.render(thumbScene, thumbCam);
  const url = thumbR.domElement.toDataURL('image/png');
  parent.add(g); g.visible = saved.vis; g.position.copy(saved.pos); g.rotation.copy(saved.rot); g.scale.copy(saved.scale);
  if (t.head) t.head.rotation.y = saved.yaw;
  if (t.wave) t.wave.visible = true;
  applySkin(t, saved.skin);
  thumbCache[key] = url;
  return url;
}
function openShop() {
  const chems = TOOL_ORDER.filter(id => unlocked(id) && TOOLS[id].kind === 'chem');
  const all = TOOL_ORDER.filter(unlocked);
  const up = all.map(id => {
    const l = lv(id), T = TOOLS[id], c = toolUpCost(id, l), max = l >= TOOL_UP_MAX;
    const sk = skinTier(l), nx = Math.min(4, sk + 1);
    const looks = `<div class="looks"><figure><img src="${toolThumb(id, sk)}" alt=""><figcaption style="color:${SKINS[sk].css}">${SKINS[sk].name}</figcaption></figure>${sk < 4 ? `<b>→</b><figure class="next"><img src="${toolThumb(id, nx)}" alt=""><figcaption style="color:${SKINS[nx].css}">${SKINS[nx].name}<br><small>з рів.${skinStart[nx] + 1}</small></figcaption></figure>` : ''}</div>`;
    return `<div class="srow tool-row">${looks}<div class="sd"><b>${T.icon} ${T.name} <i>рів.${l + 1}</i></b>
      <small class="skinline">${sk < 4 ? `Наступний вигляд: ${SKIN_DESC[nx]}` : SKIN_DESC[4]}</small>
      <small>швидкість ×${toolPowerMul(l).toFixed(2)}${max ? '' : ` → <b>×${toolPowerMul(l + 1).toFixed(2)}</b>`} · радіус ×${toolRadiusMul(l).toFixed(2)}${max ? '' : ` → <b>×${toolRadiusMul(l + 1).toFixed(2)}</b>`}</small></div>
      <button class="buy" data-up="${id}" ${max || state.money < c ? 'disabled' : ''}>${max ? 'MAX' : '$' + c}</button></div>`;
  }).join('');
  const ch = chems.map(id => {
    const T = TOOLS[id], a = inv(id);
    return `<div class="srow"><span class="si">${T.icon}</span><div class="sd"><b>${T.name}</b>
      <small>PRO: ${Math.ceil(a[1])} с · ULTRA: ${Math.ceil(a[2])} с</small></div>
      ${[1, 2].map(t => `<button class="buy t${t}" data-buy="${id}:${t}" ${state.money < TIERS[t].price ? 'disabled' : ''}>${TIERS[t].name}<br>+${TIERS[t].secs}с · $${TIERS[t].price}</button>`).join('')}</div>`;
  }).join('');
  $('shopBody').innerHTML = `<h3>Прокачка інструментів</h3><p class="note">Килими ростуть з кожним замовленням — без прокачки чистити довше.</p>${up}
    <h3>Хімія PRO / ULTRA</h3><p class="note">Basic безкоштовна. PRO ×${TIERS[1].power}, ULTRA ×${TIERS[2].power} сили і ширший розпил. Тапни по активному засобу, щоб перемкнути.</p>${ch}`;
  $('shopMoney').textContent = state.money;
  show('shop');
}
$('shopBody').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.up) {
    const id = b.dataset.up, c = toolUpCost(id, lv(id));
    if (state.money < c) return;
    const before = skinTier(lv(id));
    state.money -= c; state.toolLv[id] = lv(id) + 1;
    const after = skinTier(lv(id));
    applySkin(tools[id], after);
    if (after > before) { toast(`${TOOLS[id].icon} ${TOOLS[id].name} тепер <b>${SKINS[after].name}</b>!`, 'good'); sfx.win(); refreshToolbar(); }
  } else if (b.dataset.buy) {
    const [id, t] = b.dataset.buy.split(':'), T = TIERS[+t];
    if (state.money < T.price) return;
    state.money -= T.price; inv(id)[+t] += T.secs; state.tier[id] = +t;
  }
  save(); sfx.coin(); bumpMoney();
  const md = $('shopBody').closest('.modal'), keep = md.scrollTop; openShop(); md.scrollTop = keep;
});

function levelComplete() {
  levelDone = true; ring.visible = false; rectRing.visible = false; tools[sel].group.visible = false; toolSound(sel, false);
  const s = [true, mistakes === 0, levelTime <= par];
  const stars = s.filter(Boolean).length;
  const mult = [1, 1.25, 1.6][stars - 1];
  const earn = Math.round(pay * mult);
  addMoney(earn);
  state.stars[state.level] = Math.max(state.stars[state.level] || 0, stars);
  const isNew = addToCollection(stars);
  const setLines = checkSets();
  save();
  shineT = 0; sfx.win();
  for (let i = 0; i < 160; i++) spawn({ pos: new THREE.Vector3(rand(-0.6, 0.6), 0.2, rand(-0.6, 0.6)), vel: new THREE.Vector3(rand(-1.6, 1.6), rand(2.5, 4.5), rand(-1.6, 1.6)),
    g: 4, drag: 1.2, life: rand(1.8, 2.8), size: rand(0.05, 0.08), tex: TEX.confetti, kind: 3, rot: rand(0, 6), color: new THREE.Color().setHSL(Math.random(), 0.9, 0.6) });
  const nxt = rugSize(state.level + 1, (state.level + 1) % 3 === 0);
  $('stars').innerHTML = s.map((ok, i) => `<span class="star ${ok ? 'on' : ''}" style="animation-delay:${0.3 + i * 0.25}s">★</span>`).join('');
  $('doneLines').innerHTML = `
    <div>✅ Килим чистий</div>
    <div class="${s[1] ? '' : 'miss'}">${s[1] ? '✅' : '❌'} Без помилок порядку ${s[1] ? '' : `(помилок: ${mistakes})`}</div>
    <div class="${s[2] ? '' : 'miss'}">${s[2] ? '✅' : '⏱️'} Швидко: ${Math.round(levelTime)} с / ${par} с</div>
    <div class="pay">Оплата $${pay} × ${mult} = <b>$${earn}</b>${levelEarn - earn > 0 ? ` · монетки $${levelEarn - earn}` : ''}</div>
    <div class="colline">${isNew ? '🖼️ Новий килим у колекції!' : '🖼️ Килим уже є в колекції'} · ${Object.keys(state.collection).length} шт</div>
    ${setLines.map(t => `<div class="setdone">${t}</div>`).join('')}
    <div class="nextinfo">Далі: килим ${nxt.W.toFixed(1)}×${nxt.D.toFixed(1)} м (${(nxt.W * nxt.D).toFixed(1)} м²)</div>`;
  doneTimer = setTimeout(() => show('done'), 1700);
}

const MURK = new THREE.Color(0x6b4a24);
const tmp3 = new THREE.Vector3();
// particle landing: off the rug → floor splat; on the rug (only from the washer) → a dirty wet spot
function landDirty(color, dirt, wetRug) {
  return (x, y, z) => {
    if (y < TOP * 0.5) spawnDecal(x, 0, z, rand(0.06, 0.13) * (0.6 + dirt), color, 0.45 + dirt * 0.35);
    else if (wetRug && rug.onRug(x, z)) rug.forCells(x, z, 0.025, 0.025, (i) => { rug.water[i] = Math.max(rug.water[i], 0.75); rug.wdirt[i] = Math.max(rug.wdirt[i], dirt); });
  };
}
function bladePoint(c, hx, yaw, dir, ahead) {
  const u = rand(-hx, hx);
  return tmp.set(c.x + Math.cos(yaw) * u + dir.x * ahead, TOP + 0.02, c.z - Math.sin(yaw) * u + dir.z * ahead);
}
function dumpWave(x, z, hx, dir, col) {
  const n = 3 + Math.round(carried * 18);
  for (let k = 0; k < n; k++) {
    const px = x + rand(-hx, hx) + dir.x * rand(0.05, 0.35), pz = z + dir.z * rand(0.05, 0.35) + rand(-0.05, 0.05);
    if (!rug.onRug(px, pz)) spawnDecal(px, 0, pz, rand(0.12, 0.28) * (0.6 + carried * 2), col.getHex(), 0.55 + carriedMurk * 0.3, 22);
  }
  for (let k = 0; k < 24 + carried * 120; k++)
    spawn({ pos: new THREE.Vector3(x + rand(-hx, hx), TOP + 0.02, z), vel: new THREE.Vector3(dir.x * rand(0.6, 1.8) + rand(-0.4, 0.4), rand(0.6, 1.8), dir.z * rand(0.6, 1.8) + rand(-0.4, 0.4)),
      g: 7, life: 1.4, size: rand(0.02, 0.05), alpha: 0.9, color: col, onLand: landDirty(col.getHex(), carriedMurk, false) });
  sfx.pop(); toolSound('rinse', true, 0.6); setTimeout(() => toolSound('squeegee', false), 120);
  carried = 0;
}
function spawnSpore(x, z) {
  const a = Math.random() * Math.PI * 2, d = rand(0.25, 0.7);
  let px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
  if (!rug.onRug(px, pz, 0.08)) [px, pz] = rug.randomPoint(0.1);
  rug.splat('mold', px, pz, rand(0.035, 0.06), 0.95, 2);
  for (let k = 0; k < 24; k++) spawn({ pos: new THREE.Vector3(x, TOP + 0.05, z), vel: new THREE.Vector3((px - x) * rand(1.5, 2.5) + rand(-0.3, 0.3), rand(0.6, 1.4), (pz - z) * rand(1.5, 2.5) + rand(-0.3, 0.3)),
    g: 3, drag: 0.8, life: rand(0.5, 0.8), size: rand(0.03, 0.06), alpha: 0.7, color: k % 2 ? 0x3f6f1f : 0x8fbf5a });
}

// ================= collection =================
const THUMB_KEY = 'rugwash2-thumbs';
let thumbs = {};
try { thumbs = JSON.parse(localStorage.getItem(THUMB_KEY) || '{}'); } catch (e) { thumbs = {}; }
function makeThumb(src, round) {
  const w = round ? 160 : 140, h = round ? 160 : 210, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (round) { g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); g.clip(); }
  g.drawImage(src, 0, 0, w, h);
  // webp keeps the round rug's transparent corners and is small; browsers without it fall back to png
  return c.toDataURL(round ? 'image/webp' : 'image/jpeg', 0.85);
}
function storeThumb(level, url) {
  thumbs[level] = url;
  try { localStorage.setItem(THUMB_KEY, JSON.stringify(thumbs)); } catch (e) { /* quota: keep in memory only */ }
}
function addToCollection(stars) {
  const L = state.level, prevEntry = state.collection[L];
  state.collection[L] = { stars: Math.max(prevEntry?.stars || 0, stars), style: look.style, pal: look.palette.name, rare: look.rare, round: look.round, W: rug.W, D: rug.D };
  storeThumb(L, makeThumb(rug.tex.image, look.round));
  return !prevEntry;
}
function setProgress() {
  const items = Object.values(state.collection);
  const allStyles = [...RECT_STYLES, 'mandala'];
  const st = new Set(items.map(e => e.style)), pa = new Set(items.map(e => e.pal));
  return {
    styles: { got: allStyles.filter(x => st.has(x)).length, of: allStyles.length, items: allStyles.map(x => ({ label: STYLE_NAMES[x], got: st.has(x) })) },
    palettes: { got: PALETTES.filter(p => pa.has(p.name)).length, of: PALETTES.length, items: PALETTES.map(p => ({ label: p.name, color: p.field, got: pa.has(p.name) })) },
    rare: { got: RARE_PALETTES.filter(p => pa.has(p.name)).length, of: RARE_PALETTES.length, items: RARE_PALETTES.map(p => ({ label: p.name, color: p.field, got: pa.has(p.name) })) },
    stars: { got: Math.min(SETS.stars.need, items.filter(e => e.stars === 3).length), of: SETS.stars.need, items: [] },
  };
}
function checkSets() {
  const pr = setProgress(), lines = [];
  for (const k in SETS) {
    if (state.sets[k] || pr[k].got < pr[k].of) continue;
    state.sets[k] = true; addMoney(SETS[k].reward);
    lines.push(`🏆 Набір «${SETS[k].name}» зібрано! +$${SETS[k].reward}`);
    toast(`🏆 ${SETS[k].name}: +$${SETS[k].reward}`, 'good');
  }
  return lines;
}
function openCollection() {
  const pr = setProgress();
  $('colSets').innerHTML = Object.entries(SETS).map(([k, S]) => {
    const p = pr[k], done = state.sets[k];
    const chips = p.items.map(it => `<span class="chip ${it.got ? 'got' : ''}" title="${it.label}">${it.color ? `<i style="background:${it.color}"></i>${it.label}` : it.label}</span>`).join('');
    return `<div class="set ${done ? 'done' : ''}"><div class="sethead"><b>${S.icon} ${S.name}</b><span>${p.got}/${p.of} · ${done ? '✅ отримано' : '🎁 $' + S.reward}</span></div>
      <div class="bar"><div style="width:${(p.got / p.of) * 100}%"></div></div>${chips ? `<div class="chips">${chips}</div>` : ''}</div>`;
  }).join('');
  const levels = Object.keys(state.collection).map(Number).sort((a, b) => a - b);
  $('colGrid').innerHTML = levels.length ? levels.map(L => {
    const e = state.collection[L];
    return `<figure class="rugcard ${e.rare ? 'rare' : ''} ${e.round ? 'round' : ''}" data-level="${L}">
      <img alt="" ${thumbs[L] ? `src="${thumbs[L]}"` : ''}>
      <figcaption><b>№${L}</b> <span class="st">${'★'.repeat(e.stars)}</span><span class="dim">${'★'.repeat(3 - e.stars)}</span><br><small>${STYLE_NAMES[e.style]} · ${e.pal}${e.rare ? ' ✨' : ''}<br>${e.W.toFixed(1)}×${e.D.toFixed(1)} м</small></figcaption></figure>`;
  }).join('') : '<p class="empty">Тут з’являться відмиті килими. Почисть перший!</p>';
  $('colCount').textContent = levels.length;
  show('collection');
  // regenerate thumbnails missing from storage, one per tick
  const missing = levels.filter(L => !thumbs[L]);
  const next = () => {
    const L = missing.shift(); if (L === undefined) return;
    const lk = rugLook(L);
    storeThumb(L, makeThumb(drawRug(lk, { textile: false }), lk.round));
    const img = document.querySelector(`.rugcard[data-level="${L}"] img`); if (img) img.src = thumbs[L];
    setTimeout(next, 30);
  };
  setTimeout(next, 50);
}
$('colGrid').addEventListener('click', (e) => {
  const card = e.target.closest('.rugcard'); if (!card) return;
  const L = +card.dataset.level, lk = rugLook(L), ent = state.collection[L];
  const big = drawRug(lk); big.className = lk.round ? 'big round' : 'big';
  $('viewerBody').innerHTML = ''; $('viewerBody').appendChild(big);
  $('viewerCap').innerHTML = `Килим №${L} · ${STYLE_NAMES[lk.style]} · «${lk.palette.name}»${lk.rare ? ' · ✨ рідкісний' : ''} · ${'★'.repeat(ent.stars)}<br><small>натисни, щоб закрити</small>`;
  show('viewer'); sfx.click();
});

// ================= input =================
const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP);
const target = new THREE.Vector3(), contact = new THREE.Vector3(), prev = new THREE.Vector3(), vel = new THREE.Vector3();
let down = false;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
function pointer(e) {
  const lift = e.pointerType === 'touch' ? Math.min(80, innerHeight * 0.09) : 0;
  ndc.set(e.clientX / innerWidth * 2 - 1, -((e.clientY - lift) / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (raycaster.ray.intersectPlane(plane, tmp)) {
    const mx = rug.W / 2 + 0.4, mz = rug.D / 2 + 0.4;
    target.x = clamp(tmp.x, -mx, mx); target.z = clamp(tmp.z, -mz, mz + 0.3);
  }
}
const cv = renderer.domElement;
cv.addEventListener('pointerdown', e => {
  if (!playing || paused) return;
  cv.setPointerCapture(e.pointerId); down = true; pointer(e); hideCoach();
  if (e.pointerType === 'touch') contact.copy(target);
});
cv.addEventListener('pointermove', e => { if (rug) pointer(e); });
const up = () => { down = false; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (paused || !playing) return;
  const n = '1234567890'.indexOf(e.key);
  const list = TOOL_ORDER.filter(unlocked);
  if (n >= 0 && list[n]) { if (list[n] === sel && TOOLS[sel].kind === 'chem') cycleTier(sel); else selectTool(list[n]); }
});

// ================= tools =================
function cellPos(i) {
  return [((i % rug.gw) + 0.5) / rug.gw * rug.W - rug.W / 2, (0.5 - (Math.floor(i / rug.gw) + 0.5) / rug.gh) * rug.D];
}
const ICE = () => (Math.random() < 0.5 ? 0xffffff : 0xa8e6ff);
function applyTool(dt, c) {
  const id = sel, T = tools[id], D = TOOLS[id];
  const ti = tierOf(id), tier = TIERS[ti];
  const pw = toolPowerMul(lv(id)) * tier.power, rm = toolRadiusMul(lv(id)) * tier.radius;
  const r = (D.r || 0) * rm, rate = D.rate * pw * dt;
  const speed = vel.length();
  lastUse = gameTime;
  if (ti > 0) {
    const a = inv(id); a[ti] -= dt;
    if (a[ti] <= 0) { a[ti] = 0; toast(`${tier.name} ${D.name} закінчився — тепер Basic`, 'warn'); refreshToolbar(); }
  }
  toolSound(D.spray && id !== 'rinse' ? 'spray' : id, true, id === 'squeegee' ? clamp(speed * 0.5, 0.15, 1) : 1);
  if (T.nozzle) T.nozzle.getWorldPosition(tmp2);
  const near = rug.onRug(c.x, c.z, -r);
  const oilHere = () => near && rug.maxIn('oil', c.x, c.z, r) > 0.3;
  const wineRawHere = () => near && rug.maxIn('wine', c.x, c.z, r, i => rug.oxy[i] < 0.15) > 0.3;
  const gumWarmHere = () => near && rug.maxIn('gum', c.x, c.z, r, i => rug.frozen[i] < 0.6) > 0.3;
  const moldLiveHere = () => near && rug.maxIn('mold', c.x, c.z, r, i => rug.anti[i] < 0.5) > 0.3;
  const spores = (msg) => {
    rug.smear('mold', c.x, c.z, r, 0.15, i => rug.anti[i] < 0.5);
    if (gameTime - (cool.mold ?? -9) >= 2.5) spawnSpore(c.x, c.z);
    mistake('mold', msg);
  };

  switch (id) {
    case 'vac': {
      rug.forCells(c.x, c.z, r, r, (i, w) => { rug.dust[i] = Math.max(0, rug.dust[i] - rate * w); });
      T.head.getWorldPosition(tmp2);
      for (let k = count(240 * dt); k--;) {
        const a = Math.random() * 6.283, d = r * rand(0.6, 1.5), px = c.x + Math.cos(a) * d, pz = c.z + Math.sin(a) * d;
        if (!rug.onRug(px, pz) || rug.sample('dust', px, pz) < 0.1) continue;
        const pos = new THREE.Vector3(px, TOP + 0.02, pz), life = rand(0.2, 0.35);
        spawn({ pos, vel: tmp2.clone().sub(pos).divideScalar(life), life, size: rand(0.05, 0.1), grow: -0.6, alpha: 0.55, color: 0x8f846f });
      }
      for (const d of rug.debris) if (!d.suck && Math.hypot(d.mesh.position.x - c.x, d.mesh.position.z - c.z) < r * 1.3) d.suck = true;
      break;
    }
    case 'foam': {
      if (near && rug.maxIn('dust', c.x, c.z, r) > 0.25) mistake('mud', 'Пил з піною = багнюка! Спершу 🌪️ пилосос');
      if (oilHere()) { rug.smear('oil', c.x, c.z, r, 0.18); mistake('oil', 'Шампунь розмазує олію! Спершу 🧪 знежирювач'); }
      if (moldLiveHere()) spores('Піна розносить спори плісняви! Спершу 🧴 антисептик');
      rug.forCells(c.x, c.z, r, r, (i, w) => {
        rug.foam[i] = Math.min(1, rug.foam[i] + rate * w);
        const du = rug.dust[i];
        if (du > 0.02) { const k = Math.min(du, rate * w * 0.8); rug.dust[i] = du - k; rug.grime[i] = Math.min(1, rug.grime[i] + k * 0.7); }
      });
      sprayTo(tmp2, c.x, c.z, r * 0.85, 170, dt, 4.5, { grow: 1.4, color: 0xffffff });
      if (near) for (let k = count(14 * dt); k--;)
        spawn({ pos: tmp.set(c.x + rand(-r, r) * 0.7, TOP + 0.03, c.z + rand(-r, r) * 0.7), vel: new THREE.Vector3(rand(-0.1, 0.1), rand(0.05, 0.2), rand(-0.1, 0.1)),
          life: rand(1, 2), size: rand(0.03, 0.06), tex: TEX.bubble, kind: 1, drag: 1 });
      break;
    }
    case 'scrub': {
      if (oilHere()) { rug.smear('oil', c.x, c.z, r, 0.22); mistake('oil', 'Машина розмазує олію! Спершу 🧪 знежирювач'); }
      if (wineRawHere()) { rug.smear('wine', c.x, c.z, r, 0.22); mistake('wine', 'Втираєш вино глибше! Спершу ⚗️ плямовивідник'); }
      if (gumWarmHere()) { rug.smear('gum', c.x, c.z, r, 0.25, i => rug.frozen[i] < 0.6); mistake('gum', 'Тепла жуйка розмазується! Спершу 🧊 заморозь'); }
      if (moldLiveHere()) spores('Машина розносить спори плісняви! Спершу 🧴 антисептик');
      for (const b of rug.gumBlobs) if (b.frozen < 0.95 && Math.hypot(b.x - c.x, b.z - c.z) < r + b.r) { b.stretch = Math.min(1, b.stretch + dt * 2); rug.smear('gum', b.x, b.z, b.r * 2.2, 0.3); mistake('gum', 'Тепла жуйка розмазується! Спершу 🧊 заморозь'); }
      rug.forCells(c.x, c.z, r, r, (i, w) => {
        const gv = rug.grime[i], fo = rug.foam[i];
        if (gv > 0) {
          const ng = Math.max(0, gv - rate * w * (0.15 + 0.85 * Math.min(1, fo * 2.5)));
          rug.grime[i] = ng; rug.fdirt[i] = Math.min(1, rug.fdirt[i] + (gv - ng) * 1.4);
          if (fo > 0.38) rug.foam[i] = Math.max(0.38, fo - (gv - ng) * 0.9);
        }
        if (rug.emul[i] > 0) rug.emul[i] = Math.max(0, rug.emul[i] - rate * w * 0.7);
        if (rug.mold[i] > 0 && rug.anti[i] > 0.5) rug.mold[i] = Math.max(0, rug.mold[i] - rate * w * 0.9);
      });
      T.spin.rotation.y += dt * 28;
      T.group.position.x += rand(-0.004, 0.004); T.group.position.z += rand(-0.004, 0.004);
      const foamy = rug.sample('foam', c.x, c.z) > 0.2;
      for (let k = count((foamy ? 160 : 25) * dt); k--;) {
        const a = Math.random() * 6.283, d = r * rand(0.9, 1.25), px = c.x + Math.cos(a) * d, pz = c.z + Math.sin(a) * d;
        if (!rug.onRug(px, pz)) continue;
        spawn({ pos: tmp.set(px, TOP + rand(0.03, 0.1), pz), vel: new THREE.Vector3(Math.cos(a) * rand(0.1, 0.45), rand(0.15, 0.5), Math.sin(a) * rand(0.1, 0.45)),
          life: rand(1.6, 3.4), size: rand(0.035, 0.09), tex: TEX.bubble, kind: 1, drag: 1.4, alpha: 0.95 });
      }
      if (rug.sample('grime', c.x, c.z) > 0.15) for (let k = count(20 * dt); k--;) {
        const a = Math.random() * 6.283;
        spawn({ pos: tmp.set(c.x + Math.cos(a) * r, TOP + 0.02, c.z + Math.sin(a) * r), vel: new THREE.Vector3(Math.cos(a) * 1.2, rand(0.5, 1.2), Math.sin(a) * 1.2),
          g: 5, life: 1.2, size: rand(0.015, 0.03), color: 0x5a3a1a, alpha: 0.9, onLand: landDirty(0x5a3a1a, 0.05) });
      }
      break;
    }
    case 'rinse': {
      if (oilHere()) { rug.smear('oil', c.x, c.z, r, 0.25); mistake('oil', 'Вода розганяє олію по килиму! Спершу 🧪 знежирювач'); }
      if (wineRawHere()) { rug.smear('wine', c.x, c.z, r, 0.25, i => rug.oxy[i] < 0.15); mistake('wine', 'Вино розпливається від води! Спершу ⚗️ плямовивідник'); }
      if (moldLiveHere()) { rug.growMold(0.6); spores('Вода живить пліснявку — вона росте! Спершу 🧴 антисептик'); }
      rug.forCells(c.x, c.z, r, r, (i, w) => {
        const k = rate * w;
        // whatever is washed out ends up in the water film as murk
        const murk = Math.min(1, rug.fdirt[i] * 1.1 + rug.grime[i] * 0.6 + rug.emul[i] * 0.8 + rug.lift[i] * 0.8 + (rug.anti[i] > 0.5 ? rug.mold[i] * 0.6 : 0));
        rug.wdirt[i] = Math.max(rug.wdirt[i] * (1 - k * 0.25), murk);
        rug.foam[i] = Math.max(0, rug.foam[i] - k); rug.fdirt[i] = Math.max(0, rug.fdirt[i] - k * 1.2);
        // water alone can't lift ground-in grime — only rinses the last traces after scrubbing
        if (rug.grime[i] < 0.18) rug.grime[i] = Math.max(0, rug.grime[i] - k * 0.6);
        rug.water[i] = Math.min(1, rug.water[i] + k * 1.6);
        rug.emul[i] = Math.max(0, rug.emul[i] - k * 1.3); rug.lift[i] = Math.max(0, rug.lift[i] - k * 1.3);
        rug.oxy[i] = Math.max(0, rug.oxy[i] - k);
        if (rug.mold[i] > 0 && rug.mold[i] < 0.25 && rug.anti[i] > 0.5) rug.mold[i] = Math.max(0, rug.mold[i] - k);
      });
      sprayTo(tmp2, c.x, c.z, r * 0.5, 160, dt, 7, { size: 0.03, alpha: 0.8, color: 0xc8eeff });
      const dirtHere = clamp(rug.sample('fdirt', c.x, c.z) + rug.sample('wdirt', c.x, c.z) * 0.8 + rug.sample('grime', c.x, c.z) * 0.4, 0, 1);
      const splashCol = new THREE.Color(0xb5e4ff).lerp(MURK, dirtHere);
      for (let k = count(90 * dt); k--;)
        spawn({ pos: tmp.set(c.x, TOP + 0.02, c.z), vel: new THREE.Vector3(rand(-1.2, 1.2), rand(0.6, 1.6), rand(-1.2, 1.2)),
          g: 6, life: rand(0.3, 0.55), size: rand(0.015, 0.03), alpha: 0.85, color: splashCol, floor: true });
      // heavy dirty blobs that fly off and leave splats where they land
      for (let k = count(26 * dt); k--;) {
        const a = Math.random() * 6.283, sp = rand(1.2, 2.6);
        spawn({ pos: tmp.set(c.x, TOP + 0.03, c.z), vel: new THREE.Vector3(Math.cos(a) * sp, rand(1.0, 2.0), Math.sin(a) * sp),
          g: 7, life: 2, size: rand(0.03, 0.055), alpha: 0.9, color: splashCol, onLand: landDirty(splashCol.getHex(), dirtHere, true) });
      }
      for (let k = count(10 * dt); k--;)
        spawn({ pos: tmp.set(c.x + rand(-0.05, 0.05), TOP + 0.05, c.z + rand(-0.05, 0.05)), vel: new THREE.Vector3(rand(-0.3, 0.3), rand(0.2, 0.5), rand(-0.3, 0.3)),
          life: rand(0.6, 1), size: rand(0.12, 0.22), grow: 1.2, alpha: 0.22, color: 0xffffff, drag: 1 });
      break;
    }
    case 'squeegee': {
      // the blade is a straight edge: it clears its full width and pushes the water ahead of it
      const hx = D.rx * rm, hz = D.rz * rm, moving = speed > 0.12;
      let picked = 0, murk = 0;
      const yaw = T.yaw;
      rug.forRect(c.x, c.z, hx, hz, (i, w) => {
        const wv = rug.water[i]; if (wv <= 0) return;
        const k = moving ? 0.92 * w : Math.min(1, rate * w);
        const d = wv * k; rug.water[i] = wv - d; picked += d; murk += d * rug.wdirt[i];
        rug.wdirt[i] *= 1 - k;
      }, yaw);
      const got = picked * rug.cellArea;
      if (got > 0) { carriedMurk = (carriedMurk * carried + (murk / picked) * got) / (carried + got); carried += got; }
      const dir = tmp3.set(vel.x, 0, vel.z).normalize();
      const col = new THREE.Color(0xb5e4ff).lerp(MURK, carriedMurk);
      if (moving && carried > 0.01) for (let k = count(Math.min(120, 160 * carried) * dt * Math.min(3, speed)); k--;)
        spawn({ pos: bladePoint(c, hx, yaw, dir, 0.06), vel: new THREE.Vector3(dir.x * rand(0.5, 1.2) + rand(-0.3, 0.3), rand(0.4, 1.1), dir.z * rand(0.6, 1.4)),
          g: 6, life: 1.2, size: rand(0.015, 0.035), alpha: 0.85, color: col, onLand: landDirty(col.getHex(), carriedMurk, false) });
      // blade pushed off the rug edge → the carried wave spills onto the floor
      const ahead = rug.onRug(c.x + dir.x * 0.12, c.z + dir.z * 0.12, 0);
      if (moving && carried > 0.03 && !ahead) dumpWave(c.x + dir.x * 0.12, c.z + dir.z * 0.12, hx, dir, col);
      break;
    }
    case 'anti': {
      rug.forCells(c.x, c.z, r, r, (i, w) => { rug.anti[i] = Math.min(1, rug.anti[i] + rate * w); });
      sprayTo(tmp2, c.x, c.z, r * 0.85, 150, dt, 4.5, { grow: 1, color: 0x7dffa8 });
      break;
    }
    case 'degrease': {
      rug.forCells(c.x, c.z, r, r, (i, w) => {
        const o = rug.oil[i]; if (o <= 0) return;
        const k = Math.min(o, rate * w); rug.oil[i] = o - k; rug.emul[i] = Math.min(1, rug.emul[i] + k);
      });
      sprayTo(tmp2, c.x, c.z, r * 0.85, 150, dt, 4.5, { grow: 1, color: 0xffc04d });
      break;
    }
    case 'oxy': {
      oxyStrength = tier.power * toolPowerMul(lv(id));
      rug.forCells(c.x, c.z, r, r, (i, w) => { rug.oxy[i] = Math.min(1, rug.oxy[i] + rate * w); });
      sprayTo(tmp2, c.x, c.z, r * 0.85, 150, dt, 4.5, { grow: 1, color: 0xc9a8ff });
      break;
    }
    case 'freeze': {
      rug.forCells(c.x, c.z, r, r, (i, w) => { rug.frozen[i] = Math.min(1, rug.frozen[i] + rate * w * (rug.gum[i] > 0.05 ? 1 : 0.3)); });
      for (const b of rug.gumBlobs) if (Math.hypot(b.x - c.x, b.z - c.z) < r + b.r) {
        const was = b.frozen; b.frozen = Math.min(1, b.frozen + rate * 1.3);
        if (was < 0.95 && b.frozen >= 0.95) { floatText(b.mesh.position, '🧊'); sfx.pop(); }
      }
      sprayTo(tmp2, c.x, c.z, r * 0.8, 160, dt, 4, { grow: 1.6, alpha: 0.7, color: ICE });
      break;
    }
    case 'scraper': {
      let nearBlob = false;
      for (const b of [...rug.gumBlobs]) {
        if (Math.hypot(b.x - c.x, b.z - c.z) > r + b.r) continue;
        nearBlob = true;
        if (b.frozen >= 0.95) popGum(b);
        else { b.stretch = Math.min(1, b.stretch + dt * 2); rug.smear('gum', b.x, b.z, b.r * 2.4, 0.3); mistake('gum', 'Тепла жуйка тягнеться і мажеться! Спершу 🧊 заморозь'); }
      }
      if (!nearBlob && gumWarmHere()) { rug.smear('gum', c.x, c.z, r, 0.3, i => rug.frozen[i] < 0.6); mistake('gum', 'Шпатель розмазує теплу жуйку! Спершу 🧊 заморозь'); }
      let flakes = 0;
      rug.forCells(c.x, c.z, r, r, (i, w) => {
        if (rug.gum[i] > 0 && rug.frozen[i] > 0.6) { rug.gum[i] = Math.max(0, rug.gum[i] - rate * w); flakes++; }
      });
      if (flakes && speed > 0.1) for (let k = count(30 * dt); k--;)
        spawn({ pos: tmp.set(c.x + rand(-r, r), TOP + 0.02, c.z + rand(-r, r)), vel: new THREE.Vector3(rand(-0.6, 0.6), rand(0.5, 1.2), rand(-0.6, 0.6)),
          g: 6, life: 0.5, size: rand(0.015, 0.03), tex: TEX.shard, kind: 3, color: ICE(), floor: true });
      break;
    }
    case 'color': {
      let blocked = 0, n = 0;
      rug.forCells(c.x, c.z, r, r, (i, w) => {
        const dirt = rug.grime[i] + rug.oil[i] + rug.emul[i] + rug.wine[i] + rug.lift[i] + rug.gum[i] + rug.dust[i] + rug.mold[i];
        const ok = clamp(1 - dirt * 3, 0, 1);
        rug.fade[i] = Math.max(0, rug.fade[i] - rate * w * ok);
        if (rug.fade[i] > 0.08) { n++; if (ok < 0.5) blocked++; }
      });
      if (n > 30 && blocked / n > 0.5) warn('color', 'Фарба не лягає на бруд — спершу відмий!');
      sprayTo(tmp2, c.x, c.z, r * 0.85, 150, dt, 4, { color: () => new THREE.Color().setHSL(Math.random(), 1, 0.6) });
      for (let k = count(25 * dt); k--;) {
        const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r;
        if (!rug.onRug(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d)) continue;
        spawn({ pos: tmp.set(c.x + Math.cos(a) * d, TOP + 0.04, c.z + Math.sin(a) * d), life: rand(0.5, 0.9), size: rand(0.06, 0.12),
          tex: TEX.spark, kind: 2, color: new THREE.Color().setHSL(Math.random(), 1, 0.75) });
      }
      break;
    }
  }
  const sk = tools[id].skin;
  if (sk >= 3) for (let k = count((sk === 4 ? 30 : 14) * dt); k--;)
    spawn({ pos: tmp.set(c.x + rand(-0.15, 0.15), TOP + rand(0.03, 0.12), c.z + rand(-0.15, 0.15)), vel: new THREE.Vector3(0, rand(0.1, 0.4), 0),
      life: rand(0.4, 0.8), size: rand(0.04, 0.08), tex: TEX.spark, kind: 2, color: sk === 4 ? 0xffd54a : 0x5ff2ff });
  if (ti === 2) for (let k = count(20 * dt); k--;)
    spawn({ pos: tmp.set(c.x + rand(-r, r), TOP + 0.06, c.z + rand(-r, r)), life: 0.6, size: rand(0.05, 0.09), tex: TEX.spark, kind: 2, color: 0xe3b8ff });
}

// oxygen remover keeps working after spraying: wine → lifted residue
let moldT = 0;
function chemistry(dt) {
  if (!playing || paused) return;
  moldT += dt;
  if (moldT > 0.3) { moldT = 0; if (rug.area.moldLive > 0) rug.growMold(0.055); }
  const { oxy, wine, lift, list, gw } = rug;
  const k = 0.55 * oxyStrength * dt;
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let n = 0; n < list.length; n++) {
    const i = list[n], o = oxy[i];
    if (o <= 0.001) continue;
    const w = wine[i];
    if (w > 0) { const d = Math.min(w, k * o); wine[i] = w - d; lift[i] = Math.min(1, lift[i] + d); oxy[i] = Math.max(0, o - d * 0.5 - dt * 0.03); }
    else oxy[i] = Math.max(0, o - dt * 0.15);
    const x = i % gw, y = (i / gw) | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 >= 0) rug.markDirty(x0, y0, x1, y1);
  for (let s = 0; s < 30; s++) {
    const i = list[(Math.random() * list.length) | 0];
    if (oxy[i] > 0.1 && wine[i] > 0.05) {
      const [x, z] = cellPos(i);
      spawn({ pos: tmp.set(x, TOP + 0.01, z), vel: new THREE.Vector3(0, rand(0.05, 0.15), 0), life: rand(0.6, 1.2), size: rand(0.015, 0.035), tex: TEX.bubble, kind: 1, alpha: 0.9 });
    }
  }
}

function updateDebris(dt) {
  const head = sel === 'vac' && !levelDone ? tools.vac.head.getWorldPosition(tmp2) : null;
  for (let k = rug.debris.length - 1; k >= 0; k--) {
    const d = rug.debris[k];
    if (d.coin && !d.suck) d.mesh.rotation.y += dt * 1.5;
    if (!d.suck || !head) continue;
    d.speed += dt * 7;
    const m = d.mesh, dir = tmp.copy(head).sub(m.position), dist = dir.length();
    m.position.addScaledVector(dir.normalize(), Math.min(dist, d.speed * dt));
    m.rotation.x += dt * 10; m.rotation.z += dt * 8; m.scale.multiplyScalar(1 - dt * 1.5);
    if (dist < 0.06) {
      m.removeFromParent(); rug.debris.splice(k, 1);
      if (d.coin) { addMoney(5, head); sfx.coin(); } else sfx.pop();
    }
  }
  for (const b of rug.gumBlobs) {
    b.mesh.material.color.lerpColors(GUM_PINK, GUM_ICE, b.frozen);
    b.mesh.material.emissive.setRGB(0, 0.08 * b.frozen, 0.15 * b.frozen);
    const s = 1 + b.stretch * 0.6;
    b.mesh.scale.x = b.r * s;
  }
}

// ================= metrics, snapping, completion =================
const HL = {
  anti: [[3, 'y']],
  vac: [[0, 'x']], foam: [[0, 'y']], scrub: [[0, 'y'], [3, 'y']], rinse: [[0, 'z'], [1, 'w'], [2, 'z']], squeegee: [[0, 'w']],
  degrease: [[1, 'z']], oxy: [[2, 'x']], freeze: [[2, 'w']], scraper: [[2, 'w']], color: [[1, 'x']],
};
const HL_TYPES = { anti: ['mold'], vac: ['dust'], foam: ['grime'], scrub: ['grime', 'mold'], rinse: ['foam', 'emul', 'lift'], squeegee: ['water'], degrease: ['oil'], oxy: ['wine'], freeze: ['gum'], scraper: ['gum'], color: ['fade'] };
let hlTarget = 0;
function metrics() {
  rug.measure();
  for (const t of DIRT_ORDER) {
    peak[t] = Math.max(peak[t] || 0, rug.area[t]);
    const a = rug.area[t];
    if (a > 0 && snaps[t] === undefined && !(t === 'gum' && rug.gumBlobs.length) && !(t === 'mold' && rug.area.moldLive > 0) && REMOVERS[t].includes(sel) && gameTime - lastUse < 1.2) {
      if (a <= Math.max(0.012, 0.02 * peak[t])) snaps[t] = 0;
    }
    if (peak[t] > 0 && a <= 0 && !doneShown[t] && !DIRT[t].process) { doneShown[t] = true; toast(`✨ ${DIRT[t].icon} ${DIRT[t].name} — чисто!`, 'good'); sfx.done(); }
    if (a > 0) doneShown[t] = false;
  }
  // highlight leftovers of the current tool's targets when little is left
  const types = HL_TYPES[sel], rem = types.reduce((s, t) => s + rug.area[t], 0), pk = types.reduce((s, t) => s + (peak[t] || 0), 0);
  hlTarget = rem > 0 && (rem < 0.25 || rem / Math.max(pk, 1e-6) < 0.18) ? 1 : 0;
  for (const v of [U.uHL0.value, U.uHL1.value, U.uHL2.value, U.uHL3.value]) v.set(0, 0, 0, 0);
  for (const [tex, ch] of HL[sel]) [U.uHL0, U.uHL1, U.uHL2, U.uHL3][tex].value[ch] = 1;

  renderTasks(); renderProgress(); refreshToolbar(); updateHint();
  const clean = DIRT_ORDER.every(t => rug.area[t] <= 0) && !rug.debris.length && !rug.gumBlobs.length && !Object.keys(snaps).length;
  if (clean && !levelDone) levelComplete();
}
function runSnaps(dt) {
  for (const t in snaps) {
    snaps[t] += dt;
    rug.clearLayer(t, snaps[t] > 0.45 ? 1 : Math.min(1, dt * 7));
    if (t === 'water') rug.clearLayer('wdirt', snaps[t] > 0.45 ? 1 : Math.min(1, dt * 7));
    if (t === 'dust') for (const d of rug.debris) d.suck = true;
    if (snaps[t] > 0.45 && (t !== 'dust' || !rug.debris.length)) delete snaps[t];
  }
}

// ================= loop =================
const clock = new THREE.Clock();
const stamp = new THREE.Vector3();
function frame() {
  requestAnimationFrame(frame);
  update(Math.min(clock.getDelta(), 0.05));
  renderer.render(scene, camera);
}
function update(dt) {
  gameTime += dt; U.uTime.value = gameTime;
  const kf = 1 - Math.exp(-dt * 20);
  const px = contact.x, pz = contact.z;
  contact.x += (target.x - contact.x) * kf; contact.z += (target.z - contact.z) * kf;
  vel.set((contact.x - prev.x) / Math.max(dt, 1e-4), 0, (contact.z - prev.z) / Math.max(dt, 1e-4)); prev.copy(contact);

  if (!levelDone) {
    if (playing && !paused) levelTime += dt;
    const using = playing && !paused && down;
    const T = tools[sel], D = TOOLS[sel];
    const rm = toolRadiusMul(lv(sel)) * TIERS[tierOf(sel)].radius;
    T.hover = lerp(T.hover, T.contact ? (using ? 0 : 0.09) : (using ? -0.02 : 0.04), 1 - Math.exp(-dt * 14));
    toolPop = Math.min(1, toolPop + dt * 2.8);
    const pop = toolPop < 1 ? Math.max(0.01, 1 + Math.sin(toolPop * Math.PI) * 0.15 * (1 - toolPop) - (1 - toolPop) * 0.6) : 1;
    T.group.scale.setScalar(pop * (T.contact ? rm : 1));
    T.group.position.set(contact.x, TOP + T.hover, contact.z);
    T.group.rotation.z = lerp(T.group.rotation.z, clamp(-vel.x * 0.05, -0.22, 0.22), 0.15);
    T.group.rotation.x = lerp(T.group.rotation.x, clamp(vel.z * 0.035, -0.15, 0.15), 0.15);
    if (sel === 'scrub' && !using) T.spin.rotation.y += dt * 2;
    T.group.updateMatrixWorld(true);
    if (using) {
      // stamp the brush along the path travelled this frame so fast swipes leave no gaps
      const step = Math.max(0.02, (D.rz || D.r) * rm * 0.45);
      const n = Math.min(12, Math.max(1, Math.ceil(Math.hypot(contact.x - px, contact.z - pz) / step)));
      for (let s = 1; s <= n; s++) applyTool(dt / n, stamp.set(lerp(px, contact.x, s / n), TOP, lerp(pz, contact.z, s / n)));
    } else toolSound(sel, false);
    const isRect = sel === 'squeegee';
    ring.visible = !isRect; rectRing.visible = isRect;
    ring.position.set(contact.x, TOP + 0.004, contact.z);
    ring.scale.set((D.rx || D.r) * rm, (D.rz || D.r) * rm, 1);
    ring.material.opacity = using ? 0.25 : 0.5;
    if (isRect && using && vel.length() > 0.2) {
      // turn the blade across the stroke; it is symmetric, so pick the nearest equivalent angle
      let want = Math.atan2(-vel.x, -vel.z), cur = T.yaw;
      while (want - cur > Math.PI / 2) want -= Math.PI;
      while (want - cur < -Math.PI / 2) want += Math.PI;
      T.yaw = cur + (want - cur) * Math.min(1, dt * 12);
    }
    if (T.head) T.head.rotation.y = T.yaw;
    rectRing.position.set(contact.x, TOP + 0.004, contact.z); rectRing.rotation.y = T.yaw || 0; rectRing.plate.scale.set(D.rx * rm, D.rz * rm, 1);
    if (T.halo && T.halo.visible) { T.halo.rotation.z += dt * 2.2; T.halo.position.y = T.halo.userData.y + Math.sin(gameTime * 3) * 0.012; }
    if (T.led) T.led.material.emissiveIntensity = 2 + Math.sin(gameTime * (using ? 14 : 4)) * 1.2;
    if (T.wave) {
      if (!using) { idleT += dt; if (idleT > 0.4 && carried > 0) { carried *= Math.pow(0.25, dt); if (carried < 0.005) carried = 0; } } else idleT = 0;
      const sw = carried > 0.004 ? clamp(0.45 + carried / 0.2, 0.45, 2.2) : 0.001;
      T.wave.scale.x = lerp(T.wave.scale.x, sw, 0.2); T.wave.scale.z = T.wave.scale.x;
      const vzLocal = vel.x * Math.sin(T.yaw) + vel.z * Math.cos(T.yaw);
      if (Math.abs(vzLocal) > 0.05) T.wave.position.z = lerp(T.wave.position.z, vzLocal > 0 ? 0.05 : -0.05, 0.15);
      T.wave.material.color.set(0xa8dcff).lerp(MURK, carriedMurk * 0.85);
    }
    chemistry(dt);
    runSnaps(dt);
    metricT -= dt;
    if (metricT <= 0) { metricT = 0.15; metrics(); }
  } else {
    rugGroup.rotation.y += dt * 0.25;
    if (shineT >= 0) { shineT += dt; U.uShine.value = -0.3 + shineT * 1.3; if (shineT > 1.7) { shineT = -1; U.uShine.value = -1; } }
    if (Math.random() < dt * 12) spawn({ pos: tmp.set(rand(-rug.W / 2, rug.W / 2), TOP + 0.05, rand(-rug.D / 2, rug.D / 2)), life: 0.8, size: rand(0.08, 0.14), tex: TEX.spark, kind: 2, color: 0xfff3c4 });
  }
  U.uHLOn.value = lerp(U.uHLOn.value, hlTarget && !levelDone ? 1 : 0, 1 - Math.exp(-dt * 4));
  updateDebris(dt);
  updateParticles(dt);
  updateDecals(dt);
  rug.upload();
  if (shakeT > 0) {
    shakeT -= dt;
    camera.position.copy(camBase).add(tmp.set(rand(-1, 1), rand(-1, 1), 0).multiplyScalar(0.025 * shakeT / 0.25));
  } else camera.position.copy(camBase);
}

// debug hooks for automated play-testing (only with ?debug in the URL)
if (new URLSearchParams(location.search).has('debug')) window.dbg = {
  rug: () => rug, select: selectTool, state, recommend: () => recommend(), openCollection,
  bounds: () => rugScreenRect(),
  start(level) { state.level = level; startLevel(); },
  // deterministic simulation: drive the tool in world coords and advance n fixed steps
  drive(x, z, press) { target.set(x, TOP, z); down = press; },
  tick(n = 1, dt = 1 / 60) { for (let k = 0; k < n; k++) update(dt); },
  carried: () => carried,
  focus(x, z, d) { camTarget.set(x, 0, z); camBase.set(x, d * 0.84, z + d * 0.55); camera.position.copy(camBase); camera.lookAt(camTarget); },
  refit: () => fitCamera(),
  skin(id, l) { state.toolLv[id] = l; applySkin(tools[id], skinTier(l)); refreshToolbar(); },
  info: () => ({ sel, mistakes, levelTime, levelDone, paused, money: state.money, area: { ...rug.area }, blobs: rug.gumBlobs.length, debris: rug.debris.length }),
};

$('moneyVal').textContent = state.money;
startLevel();
frame();
// everything is initialised: drop the loader and show the title
// (not tied to requestAnimationFrame, which does not run in background tabs)
window.__ready = true; clearTimeout(window.__bootTimer);
$('loader').classList.add('out'); setTimeout(() => $('loader').classList.add('hidden'), 600);
showStart();
