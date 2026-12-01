// Procedural, very saturated rug patterns drawn on a 2D canvas.
import { rng, pick, lighten, darken, mixHex, TAU } from './util.js';

export const PALETTES = [
  { name: 'Рубін',   ink: '#1a0612', line: '#fff1c9', field: '#e3122f', field2: '#ff4a5c', border: '#0d2f8a', accent: '#ffcc1f', c1: '#00b8a9', c2: '#ff7b00', c3: '#ff4fa8', c4: '#7c3aed' },
  { name: 'Тропік',  ink: '#04211f', line: '#fff8d6', field: '#00a896', field2: '#19d1b6', border: '#ff2d6f', accent: '#ffe03d', c1: '#ff8a00', c2: '#7b2ff7', c3: '#00d4ff', c4: '#b6f23b' },
  { name: 'Сапфір',  ink: '#07123f', line: '#fff4d6', field: '#1446d6', field2: '#3c78ff', border: '#f5a800', accent: '#ffe27a', c1: '#e8243c', c2: '#18c29c', c3: '#ff8c1a', c4: '#ff5fbf' },
  { name: 'Цукерка', ink: '#3a1452', line: '#ffffff', field: '#ff6fb9', field2: '#ffa3d6', border: '#6a3df0', accent: '#fff27a', c1: '#1fd8bf', c2: '#ff4f6e', c3: '#45b4ff', c4: '#ffb23f' },
  { name: 'Захід',   ink: '#2b0a2e', line: '#ffe9c4', field: '#ff5a1f', field2: '#ff8a4a', border: '#5b1a8c', accent: '#ffd23f', c1: '#ff2e63', c2: '#18c4b6', c3: '#ffe1a8', c4: '#3a86ff' },
  { name: 'Смарагд', ink: '#04281a', line: '#fff7e0', field: '#0fa560', field2: '#33d184', border: '#d0105c', accent: '#ffd54f', c1: '#ff6a3d', c2: '#22b4f5', c3: '#ffef9e', c4: '#8b3ff5' },
  { name: 'Аметист', ink: '#1d0838', line: '#fdeeff', field: '#8a2be2', field2: '#ad5cff', border: '#00b59c', accent: '#ffcf33', c1: '#ff4d8d', c2: '#3fe0ff', c3: '#ff9b26', c4: '#c6ff3d' },
  { name: 'Лимонад', ink: '#1f2a05', line: '#ffffff', field: '#ffcf0a', field2: '#ffe566', border: '#0077ff', accent: '#ff3d7f', c1: '#00c2a8', c2: '#ff6b00', c3: '#7a2bff', c4: '#ff2b2b' },
];
export const RARE_PALETTES = [
  { name: 'Золотий', rare: true, ink: '#1a0d00', line: '#fff3c0', field: '#8a0b24', field2: '#b8193a', border: '#0b1d4d', accent: '#ffc93c', c1: '#ffd966', c2: '#e8a317', c3: '#2ec4b6', c4: '#ff6f91' },
  { name: 'Неон',    rare: true, ink: '#070214', line: '#f8f0ff', field: '#1c0b4a', field2: '#35188a', border: '#ff1f8f', accent: '#22f7ff', c1: '#b8ff2e', c2: '#ffd21f', c3: '#ff5c1f', c4: '#a64dff' },
  { name: 'Веселка', rare: true, rainbow: true, ink: '#1b1030', line: '#ffffff', field: '#ff2d55', field2: '#ff6482', border: '#5b2bd6', accent: '#ffcc00', c1: '#34c759', c2: '#007aff', c3: '#af52de', c4: '#ff9500' },
];
export const RECT_STYLES = ['persian', 'kilim', 'garden', 'patchwork', 'waves'];
export const STYLE_NAMES = { persian: 'Перський', kilim: 'Кілім', garden: 'Квітковий сад', patchwork: 'Клаптиковий', waves: 'Веселкові хвилі', mandala: 'Мандала' };

// ---------- primitives ----------
function paint(g, fill, stroke, lw) {
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 3; g.lineJoin = 'round'; g.stroke(); }
}
function rg(g, x, y, r, col) {
  const gr = g.createRadialGradient(x - r * 0.28, y - r * 0.32, r * 0.05, x, y, r * 1.05);
  gr.addColorStop(0, lighten(col, 0.5)); gr.addColorStop(0.55, col); gr.addColorStop(1, darken(col, 0.18));
  return gr;
}
function circle(g, x, y, r, fill, stroke, lw) { g.beginPath(); g.arc(x, y, Math.max(0.5, r), 0, TAU); paint(g, fill, stroke, lw); }
function ball(g, x, y, r, col, stroke, lw) { circle(g, x, y, r, rg(g, x, y, r, col), stroke, lw); }
function petal(g, r, w, col, stroke, lw) {
  g.beginPath(); g.moveTo(0, 0);
  g.bezierCurveTo(r * w, -r * 0.25, r * w, -r * 0.8, 0, -r);
  g.bezierCurveTo(-r * w, -r * 0.8, -r * w, -r * 0.25, 0, 0);
  const gr = g.createLinearGradient(0, 0, 0, -r);
  gr.addColorStop(0, darken(col, 0.22)); gr.addColorStop(0.55, col); gr.addColorStop(1, lighten(col, 0.45));
  paint(g, gr, stroke, lw);
}
function bloom(g, x, y, r, cols, P, { n = 8, rot = 0, layers = 2 } = {}) {
  const lw = Math.max(1.2, r * 0.045);
  g.save(); g.translate(x, y); g.rotate(rot);
  for (let L = 0; L < layers; L++) {
    const rr = r * (1 - L * 0.3), col = cols[L % cols.length];
    for (let i = 0; i < n; i++) { g.save(); g.rotate(i * TAU / n + L * Math.PI / n); petal(g, rr, 0.44, col, P.ink, lw); g.restore(); }
  }
  g.restore();
  ball(g, x, y, r * 0.27, cols[cols.length - 1], P.ink, lw);
  if (r > 14) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; circle(g, x + Math.cos(a) * r * 0.15, y + Math.sin(a) * r * 0.15, r * 0.035, P.line); }
}
function star(g, x, y, r1, r2, n, fill, stroke, lw, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, r = i % 2 ? r2 : r1; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); }
  g.closePath(); paint(g, fill, stroke, lw); g.restore();
}
function lozenge(g, x, y, w, h, fill, stroke, lw, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.beginPath();
  g.moveTo(0, -h); g.lineTo(w, 0); g.lineTo(0, h); g.lineTo(-w, 0); g.closePath(); paint(g, fill, stroke, lw); g.restore();
}
function leaf(g, x, y, len, rot, col, P) { g.save(); g.translate(x, y); g.rotate(rot); petal(g, len, 0.36, col, P.ink, 1.6); g.restore(); }
// kilim-style stepped diamond from square blocks; rings = [{r, col}] outer→inner
function blockDiamond(g, cx, cy, bs, rings, ink, hooks = true) {
  const R0 = rings[0].r;
  const fillLayer = (r, col) => {
    g.fillStyle = col;
    for (let j = -r; j <= r; j++) { const w = r - Math.abs(j); g.fillRect(cx - (w + 0.5) * bs, cy + (j - 0.5) * bs, (2 * w + 1) * bs, bs); }
  };
  if (hooks) {
    g.fillStyle = ink;
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      for (let k = 1; k <= 3; k++) g.fillRect(cx + (dx * (R0 + k) - 0.5 - (dy ? 0.5 : 0)) * bs, cy + (dy * (R0 + k) - 0.5 - (dx ? 0.5 : 0)) * bs, (dy ? 2 : 1) * bs, (dx ? 2 : 1) * bs);
      const tx = cx + dx * (R0 + 3) * bs, ty = cy + dy * (R0 + 3) * bs;
      g.fillRect(tx - (dy ? 2.5 : 0.5) * bs, ty - (dx ? 2.5 : 0.5) * bs, (dy ? 5 : 1) * bs, (dx ? 5 : 1) * bs);
    }
    g.fillStyle = rings[1] ? rings[1].col : rings[0].col;
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const tx = cx + dx * (R0 + 3) * bs, ty = cy + dy * (R0 + 3) * bs;
      g.fillRect(tx - 0.35 * bs, ty - 0.35 * bs, 0.7 * bs, 0.7 * bs);
    }
  }
  for (const { r, col } of rings) { fillLayer(r, ink); if (r > 0) fillLayer(r - 1, col); }
}
function dotRing(g, cx, cy, r, n, dr, col, stroke) { for (let i = 0; i < n; i++) { const a = i / n * TAU; circle(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, dr, col, stroke, 1.2); } }
function rectFill(g, w, h, i, col) { g.fillStyle = col; g.fillRect(i, i, w - 2 * i, h - 2 * i); }
function sides(i, w, h) {
  return [
    { x: i, y: i, dx: 1, dy: 0, nx: 0, ny: 1, len: w - 2 * i },
    { x: w - i, y: i, dx: 0, dy: 1, nx: -1, ny: 0, len: h - 2 * i },
    { x: w - i, y: h - i, dx: -1, dy: 0, nx: 0, ny: -1, len: w - 2 * i },
    { x: i, y: h - i, dx: 0, dy: -1, nx: 1, ny: 0, len: h - 2 * i },
  ];
}

// ---------- frame / border for rectangular rugs ----------
function frame(g, w, h, P, R, kind) {
  rectFill(g, w, h, 0, P.ink);
  rectFill(g, w, h, 7, P.accent);
  rectFill(g, w, h, 13, P.ink);
  rectFill(g, w, h, 16, P.c1);
  for (const s of sides(23, w, h)) for (let t = 10; t < s.len; t += 16) circle(g, s.x + s.dx * t, s.y + s.dy * t, 3.4, P.line);
  rectFill(g, w, h, 30, P.ink);
  const b0 = 33, B = 86, bm = b0 + B / 2;
  // main band with soft gradient
  rectFill(g, w, h, b0, P.border);
  // saw teeth on both edges of the band
  for (const [off, dir] of [[b0, 1], [b0 + B, -1]]) {
    for (const s of sides(off, w, h)) {
      const n = Math.round(s.len / 22);
      for (let k = 0; k < n; k++) {
        const t0 = k * s.len / n, t1 = (k + 1) * s.len / n, tm = (t0 + t1) / 2;
        g.beginPath();
        g.moveTo(s.x + s.dx * t0, s.y + s.dy * t0); g.lineTo(s.x + s.dx * t1, s.y + s.dy * t1);
        g.lineTo(s.x + s.dx * tm + s.nx * 10 * dir, s.y + s.dy * tm + s.ny * 10 * dir); g.closePath();
        paint(g, k % 2 ? P.accent : P.c3, P.ink, 1.5);
      }
    }
  }
  // flowing vine through the band
  for (const s of sides(bm, w, h)) {
    for (const [col, lw] of [[P.ink, 8], [P.c1, 4]]) {
      g.beginPath();
      for (let t = 0; t <= s.len; t += 6) {
        const o = Math.sin(t / s.len * Math.PI * Math.round(s.len / 90)) * B * 0.2;
        g.lineTo(s.x + s.dx * t + s.nx * o, s.y + s.dy * t + s.ny * o);
      }
      g.strokeStyle = col; g.lineWidth = lw; g.stroke();
    }
  }
  // motifs along band
  const cA = [P.c3, P.accent, P.c4], cB = [P.c2, P.c3, P.accent];
  for (const s of sides(bm, w, h)) {
    const n = Math.round(s.len / 90);
    for (let k = 0; k <= n; k++) {
      const t = k * s.len / n, x = s.x + s.dx * t, y = s.y + s.dy * t;
      if (kind === 'kilim') blockDiamond(g, x, y, 5, [{ r: 6, col: k % 2 ? P.accent : P.c3 }, { r: 4, col: P.c1 }, { r: 2, col: P.line }], P.ink, false);
      else if (kind === 'stars') { star(g, x, y, 30, 15, 8, rg(g, x, y, 30, k % 2 ? P.accent : P.c3), P.ink, 2.5); ball(g, x, y, 9, P.c4, P.ink, 2); }
      else bloom(g, x, y, 31, k % 2 ? cA : cB, P, { n: 8 });
      if (k < n) {
        const t2 = t + s.len / n / 2, x2 = s.x + s.dx * t2, y2 = s.y + s.dy * t2;
        lozenge(g, x2, y2, 11, 17, rg(g, x2, y2, 17, P.accent), P.ink, 2, Math.atan2(s.dy, s.dx));
        circle(g, x2, y2, 4, P.c4);
      }
    }
  }
  const i2 = b0 + B;
  rectFill(g, w, h, i2, P.ink);
  rectFill(g, w, h, i2 + 4, P.accent);
  for (const s of sides(i2 + 7, w, h)) for (let t = 8; t < s.len; t += 13) circle(g, s.x + s.dx * t, s.y + s.dy * t, 2.4, P.c4);
  rectFill(g, w, h, i2 + 11, P.ink);
  const F = i2 + 14;
  return { x: F, y: F, w: w - 2 * F, h: h - 2 * F };
}
function fieldGradient(g, F, P) {
  const cx = F.x + F.w / 2, cy = F.y + F.h / 2;
  const gr = g.createRadialGradient(cx, cy, 10, cx, cy, Math.max(F.w, F.h) * 0.75);
  gr.addColorStop(0, P.field2); gr.addColorStop(1, P.field);
  g.fillStyle = gr; g.fillRect(F.x, F.y, F.w, F.h);
}
// draw fn(x,y,sx,sy) at 4 mirrored positions around center
function mirror4(cx, cy, x, y, fn) { fn(x, y, 1, 1); fn(2 * cx - x, y, -1, 1); fn(x, 2 * cy - y, 1, -1); fn(2 * cx - x, 2 * cy - y, -1, -1); }

// ---------- styles ----------
function persian(g, F, P, R) {
  const cx = F.x + F.w / 2, cy = F.y + F.h / 2;
  fieldGradient(g, F, P);
  g.save(); g.beginPath(); g.rect(F.x, F.y, F.w, F.h); g.clip();
  // diamond lattice
  const s = 74, lc = lighten(P.field, 0.28);
  g.strokeStyle = lc; g.lineWidth = 3;
  for (let k = -30; k <= 30; k++) {
    g.beginPath(); g.moveTo(cx + k * s - 2000, cy - 2000); g.lineTo(cx + k * s + 2000, cy + 2000); g.stroke();
    g.beginPath(); g.moveTo(cx + k * s + 2000, cy - 2000); g.lineTo(cx + k * s - 2000, cy + 2000); g.stroke();
  }
  for (let j = -12; j <= 12; j++) for (let i = -8; i <= 8; i++) {
    const x = cx + i * s, y = cy + j * s + (Math.abs(i) % 2 ? s / 2 : 0);
    bloom(g, x, y, 12, [(i + j) % 2 ? P.c3 : P.accent, P.line], P, { n: 4, layers: 1, rot: Math.PI / 4 });
  }
  // mirrored scatter
  for (let k = 0; k < 7; k++) {
    const x = F.x + 40 + R() * (F.w / 2 - 70), y = F.y + 40 + R() * (F.h / 2 - 70);
    const cols = [pick([P.c1, P.c2, P.c4], R), pick([P.accent, P.c3], R), P.line], rr = 18 + R() * 14, rot = R() * TAU, lc2 = pick([P.c1, P.c4], R);
    mirror4(cx, cy, x, y, (mx, my, sx, sy) => {
      leaf(g, mx, my, rr * 1.6, rot * sx * sy, lc2, P); leaf(g, mx, my, rr * 1.4, (rot + 2) * sx * sy, lc2, P);
      bloom(g, mx, my, rr, cols, P, { n: 6 });
    });
  }
  // corner spandrels
  for (const [qx, qy] of [[F.x, F.y], [F.x + F.w, F.y], [F.x, F.y + F.h], [F.x + F.w, F.y + F.h]]) {
    g.beginPath(); g.ellipse(qx, qy, F.w * 0.36, F.h * 0.23, 0, 0, TAU); paint(g, P.accent, P.ink, 4);
    g.beginPath(); g.ellipse(qx, qy, F.w * 0.33, F.h * 0.205, 0, 0, TAU); paint(g, P.border, P.ink, 3);
    const dx = qx < cx ? 1 : -1, dy = qy < cy ? 1 : -1;
    bloom(g, qx + dx * F.w * 0.12, qy + dy * F.h * 0.08, 40, [P.c3, P.accent, P.c4], P, { n: 8 });
    bloom(g, qx + dx * F.w * 0.25, qy + dy * F.h * 0.035, 20, [P.c1, P.line], P, { n: 6 });
    bloom(g, qx + dx * F.w * 0.045, qy + dy * F.h * 0.16, 20, [P.c1, P.line], P, { n: 6 });
  }
  // pendants
  const Rm = F.w * 0.32;
  for (const sgn of [-1, 1]) {
    const py = cy + sgn * Rm * 1.62;
    lozenge(g, cx, py, 44, 64, P.accent, P.ink, 4); lozenge(g, cx, py, 36, 54, rg(g, cx, py, 50, P.c4), P.ink, 2);
    bloom(g, cx, py, 28, [P.c3, P.accent, P.line], P, { n: 6 });
    circle(g, cx, py + sgn * 74, 11, rg(g, cx, py + sgn * 74, 11, P.accent), P.ink, 2.5);
  }
  // medallion
  g.save(); g.translate(cx, cy); g.scale(1, 1.32);
  for (let k = 0; k < 20; k++) { const a = k / 20 * TAU; circle(g, Math.cos(a) * Rm * 0.88, Math.sin(a) * Rm * 0.88, Rm * 0.17, P.accent, P.ink, 3); }
  circle(g, 0, 0, Rm * 0.9, P.accent);
  circle(g, 0, 0, Rm * 0.82, P.ink);
  circle(g, 0, 0, Rm * 0.78, rg(g, 0, 0, Rm * 0.78, P.border));
  star(g, 0, 0, Rm * 0.76, Rm * 0.52, 12, rg(g, 0, 0, Rm * 0.76, P.c1), P.ink, 3);
  for (let k = 0; k < 12; k++) { const a = (k + 0.5) / 12 * TAU; bloom(g, Math.sin(a) * Rm * 0.62, -Math.cos(a) * Rm * 0.62, Rm * 0.1, [P.accent, P.line], P, { n: 6, layers: 1 }); }
  circle(g, 0, 0, Rm * 0.48, P.accent, P.ink, 3);
  circle(g, 0, 0, Rm * 0.43, rg(g, 0, 0, Rm * 0.43, P.field));
  bloom(g, 0, 0, Rm * 0.4, [P.c3, P.c2, P.accent], P, { n: 10, layers: 3 });
  g.restore();
  g.restore();
}

function kilim(g, F, P, R) {
  const cx = F.x + F.w / 2, cy = F.y + F.h / 2, bs = 11;
  g.fillStyle = P.field; g.fillRect(F.x, F.y, F.w, F.h);
  g.save(); g.beginPath(); g.rect(F.x, F.y, F.w, F.h); g.clip();
  // background tiny crosses
  for (let y = F.y + 20; y < F.y + F.h; y += 44) for (let x = F.x + 20 + ((y / 44) % 2) * 22; x < F.x + F.w; x += 44) {
    g.fillStyle = lighten(P.field, 0.3); g.fillRect(x - 6, y - 2, 12, 4); g.fillRect(x - 2, y - 6, 4, 12);
  }
  const cols = [P.accent, P.c1, P.c3, P.c4, P.c2, P.line];
  const zig = (y0, colA, colB) => {
    for (let k = 0; k * bs < F.w + bs; k++) {
      const off = Math.abs(((k % 8) + 8) % 8 - 4);
      g.fillStyle = P.ink; g.fillRect(F.x + k * bs, y0 + off * bs - bs, bs, bs * 4);
      g.fillStyle = colA; g.fillRect(F.x + k * bs, y0 + off * bs, bs, bs);
      g.fillStyle = colB; g.fillRect(F.x + k * bs, y0 + off * bs + bs, bs, bs);
    }
  };
  const n = 3, gap = F.h / n;
  zig(F.y + 8, P.accent, P.c3); zig(F.y + F.h - 60, P.accent, P.c3);
  for (let k = 0; k < n; k++) {
    const y = F.y + gap * (k + 0.5), r = Math.floor(Math.min(F.w / bs / 2 - 6, gap / bs / 2 - 4));
    const off = k % 2;
    const rings = [];
    for (let q = 0; q < 6; q++) rings.push({ r: Math.max(0, r - q * 3), col: cols[(q + off * 2) % cols.length] });
    blockDiamond(g, cx, y, bs, rings, P.ink);
    // half diamonds on the sides
    for (const sx of [F.x, F.x + F.w]) blockDiamond(g, sx, y, bs, [{ r: 10, col: P.c4 }, { r: 7, col: P.accent }, { r: 4, col: P.c1 }, { r: 1, col: P.line }], P.ink, false);
    if (k < n - 1) zig(F.y + gap * (k + 1) - 24, P.c1, P.accent);
  }
  // small mirrored diamonds
  for (let k = 0; k < 6; k++) {
    const x = F.x + 50 + R() * (F.w / 2 - 120), y = F.y + 60 + R() * (F.h / 2 - 90), c = pick([P.c1, P.c3, P.c4, P.accent], R);
    mirror4(cx, cy, x, y, (mx, my) => blockDiamond(g, mx, my, 6, [{ r: 4, col: c }, { r: 2, col: P.line }], P.ink, false));
  }
  g.restore();
}

function garden(g, F, P, R) {
  const cx = F.x + F.w / 2, cy = F.y + F.h / 2;
  fieldGradient(g, F, P);
  g.save(); g.beginPath(); g.rect(F.x, F.y, F.w, F.h); g.clip();
  const leafC = mixHex(P.c1, '#22c55e', 0.45);
  // background: tiny four-petal flowers in a diagonal grid
  for (let y = F.y + 10, row = 0; y < F.y + F.h; y += 40, row++) for (let x = F.x + 10 + (row % 2) * 20; x < F.x + F.w; x += 40)
    bloom(g, x, y, 7, [lighten(P.field, 0.4), P.line], P, { n: 4, layers: 1, rot: Math.PI / 4 });
  // big blooms with leaf rosettes on a curly vine (one quadrant, mirrored 4x)
  const zones = [[0.3, 0.22], [0.76, 0.3], [0.42, 0.6], [0.8, 0.76], [0.18, 0.9]];
  const big = zones.map(([zx, zy]) => ({
    x: cx + (zx + (R() - 0.5) * 0.06) * F.w / 2, y: cy - (zy + (R() - 0.5) * 0.04) * F.h / 2, r: 58 + R() * 30,
    cols: [pick([P.c3, P.c2, P.c4, P.c1], R), pick([P.accent, P.line, P.c3], R), P.accent], rot: R() * TAU,
  }));
  const small = [];
  for (let k = 0; k < 12; k++) small.push({ x: cx + (0.05 + R() * 0.9) * F.w / 2, y: cy - (0.08 + R() * 0.9) * F.h / 2, r: 16 + R() * 14, cols: [pick([P.c3, P.accent, P.c4, P.c2, P.c1], R), P.line] });
  mirror4(cx, cy, 0, 0, (_, __, sx, sy) => {
    const M = b => [cx + (b.x - cx) * sx, cy + (b.y - cy) * sy];
    g.beginPath(); g.moveTo(cx, cy);
    for (const b of big) { const [x, y] = M(b); g.quadraticCurveTo((x + cx) / 2 + 50 * sx, y + 60 * sy, x, y); }
    g.strokeStyle = P.ink; g.lineWidth = 11; g.stroke(); g.strokeStyle = leafC; g.lineWidth = 6; g.stroke();
    for (const b of big) {
      const [x, y] = M(b);
      for (let k = 0; k < 7; k++) { const a = b.rot + k * TAU / 7; leaf(g, x + Math.cos(a) * b.r * 0.55, y + Math.sin(a) * b.r * 0.55, b.r * 0.8, a + Math.PI / 2, k % 2 ? leafC : lighten(leafC, 0.2), P); }
    }
    for (const b of small) { const [x, y] = M(b); bloom(g, x, y, b.r, b.cols, P, { n: 6, layers: 1, rot: b.r }); }
    for (const b of big) { const [x, y] = M(b); bloom(g, x, y, b.r, b.cols, P, { n: 9, layers: 3, rot: b.rot }); }
  });
  // centrepiece
  circle(g, cx, cy, 130, P.accent, P.ink, 4);
  circle(g, cx, cy, 120, rg(g, cx, cy, 120, P.border), P.ink, 3);
  dotRing(g, cx, cy, 108, 36, 4, P.line);
  bloom(g, cx, cy, 98, [P.c3, P.c2, P.accent], P, { n: 12, layers: 3 });
  g.restore();
}
function lerpQ(a, b, c, t) { return (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c; }

function patchwork(g, F, P, R) {
  const cols = 4, rows = 6, tw = F.w / cols, th = F.h / rows;
  const fills = [P.c1, P.c3, P.accent, P.c4, P.c2, P.field2, P.border];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = F.x + i * tw, y = F.y + j * th, mx = x + tw / 2, my = y + th / 2;
    const c = fills[(i * 2 + j * 3) % fills.length], c2 = fills[(i * 2 + j * 3 + 3) % fills.length], c3 = fills[(i * 2 + j * 3 + 5) % fills.length];
    const gr = g.createLinearGradient(x, y, x + tw, y + th); gr.addColorStop(0, lighten(c, 0.2)); gr.addColorStop(1, c);
    g.fillStyle = gr; g.fillRect(x, y, tw, th);
    g.strokeStyle = P.ink; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, tw - 4, th - 4);
    g.setLineDash([8, 6]); g.strokeStyle = P.line; g.lineWidth = 2.5; g.strokeRect(x + 10, y + 10, tw - 20, th - 20); g.setLineDash([]);
    const m = Math.min(tw, th) * 0.36, type = (i + j * 2) % 4;
    if (type === 0) bloom(g, mx, my, m, [c2, c3, P.line], P, { n: 8, layers: 2 });
    else if (type === 1) { star(g, mx, my, m, m * 0.5, 8, rg(g, mx, my, m, c2), P.ink, 3); ball(g, mx, my, m * 0.32, c3, P.ink, 2.5); }
    else if (type === 2) blockDiamond(g, mx, my, Math.max(5, m / 7), [{ r: 6, col: c2 }, { r: 4, col: c3 }, { r: 2, col: P.line }], P.ink, false);
    else for (let k = 4; k >= 1; k--) circle(g, mx, my, m * k / 4, [c2, c3, P.line, P.ink][k % 4], P.ink, 2.5);
  }
}

function waves(g, F, P, R) {
  const cx = F.x + F.w / 2, cy = F.y + F.h / 2;
  const seq = P.rainbow
    ? ['#ff2d55', '#ff9500', '#ffcc00', '#34c759', '#00c7be', '#007aff', '#5856d6', '#af52de']
    : [P.c1, P.accent, P.c3, P.c4, P.c2, P.field2];
  const N = 14, bh = F.h / N, amp = 18, per = F.w / (2 + Math.floor(R() * 2)), ph = R() * TAU;
  g.save(); g.beginPath(); g.rect(F.x, F.y, F.w, F.h); g.clip();
  for (let k = -1; k < N; k++) {
    const y0 = F.y + k * bh;
    g.beginPath();
    for (let x = F.x - 5; x <= F.x + F.w + 5; x += 6) g.lineTo(x, y0 + Math.sin((x / per) * TAU + ph + k * 0.9) * amp);
    g.lineTo(F.x + F.w + 5, F.y + F.h + 50); g.lineTo(F.x - 5, F.y + F.h + 50); g.closePath();
    const c = seq[((k % seq.length) + seq.length) % seq.length];
    const gr = g.createLinearGradient(0, y0 - amp, 0, y0 + bh + amp); gr.addColorStop(0, lighten(c, 0.3)); gr.addColorStop(1, c);
    paint(g, gr, P.ink, 4);
    for (let x = F.x + 10; x < F.x + F.w; x += 22) circle(g, x, y0 + Math.sin((x / per) * TAU + ph + k * 0.9) * amp + bh * 0.5, 3, P.line);
  }
  // sun medallion
  const Rs = F.w * 0.3;
  star(g, cx, cy, Rs * 1.15, Rs * 0.82, 24, rg(g, cx, cy, Rs * 1.15, P.accent), P.ink, 3);
  circle(g, cx, cy, Rs * 0.86, P.ink);
  for (let k = 0; k < 6; k++) circle(g, cx, cy, Rs * (0.82 - k * 0.12), rg(g, cx, cy, Rs, seq[k % seq.length]), P.ink, 2.5);
  bloom(g, cx, cy, Rs * 0.3, [P.line, P.accent, P.c3], P, { n: 10, layers: 2 });
  g.restore();
}

function mandala(g, S, P, R) {
  const cx = S / 2, cy = S / 2, Rr = S / 2 - 4;
  g.fillStyle = P.ink; g.fillRect(0, 0, S, S);
  const scal = 56;
  for (let i = 0; i < scal; i++) { const a = i / scal * TAU; circle(g, cx + Math.cos(a) * (Rr - 16), cy + Math.sin(a) * (Rr - 16), 16, i % 2 ? P.accent : P.c3, P.ink, 2.5); }
  circle(g, cx, cy, Rr - 24, rg(g, cx, cy, Rr, P.border), P.ink, 3);
  dotRing(g, cx, cy, Rr - 36, 90, 4, P.line);
  // teeth ring
  const r1 = Rr - 48, r2 = Rr - 92, nt = 48;
  for (let i = 0; i < nt; i++) {
    const a0 = i / nt * TAU, a1 = (i + 1) / nt * TAU, am = (a0 + a1) / 2;
    g.beginPath(); g.moveTo(cx + Math.cos(a0) * r1, cy + Math.sin(a0) * r1); g.lineTo(cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1);
    g.lineTo(cx + Math.cos(am) * r2, cy + Math.sin(am) * r2); g.closePath(); paint(g, i % 2 ? P.c1 : P.c4, P.ink, 2);
  }
  circle(g, cx, cy, r2, P.ink);
  circle(g, cx, cy, r2 - 4, rg(g, cx, cy, r2, P.field));
  // lotus petal ring
  const np = 20 + Math.floor(R() * 3) * 4, rp = r2 - 6;
  for (let i = 0; i < np; i++) { g.save(); g.translate(cx, cy); g.rotate(i / np * TAU); g.translate(0, -rp * 0.55); g.rotate(Math.PI); g.translate(0, 0); petal(g, -rp * 0.45, 0.42, i % 2 ? P.c3 : P.c2, P.ink, 2.5); g.restore(); }
  for (let i = 0; i < np; i++) { const a = (i + 0.5) / np * TAU; ball(g, cx + Math.sin(a) * rp * 0.93, cy - Math.cos(a) * rp * 0.93, 9, P.accent, P.ink, 2); }
  // bloom band
  const nb = 12, rb = rp * 0.45;
  circle(g, cx, cy, rp * 0.58, P.ink);
  circle(g, cx, cy, rp * 0.555, rg(g, cx, cy, rp * 0.6, P.border));
  for (let i = 0; i < nb; i++) { const a = i / nb * TAU; bloom(g, cx + Math.cos(a) * rb, cy + Math.sin(a) * rb, 30, [i % 2 ? P.c4 : P.c1, P.accent, P.line], P, { n: 7 }); }
  star(g, cx, cy, rp * 0.34, rp * 0.24, 16, rg(g, cx, cy, rp * 0.34, P.accent), P.ink, 3);
  circle(g, cx, cy, rp * 0.24, rg(g, cx, cy, rp * 0.24, P.c3), P.ink, 3);
  bloom(g, cx, cy, rp * 0.22, [P.c2, P.accent, P.line], P, { n: 12, layers: 3 });
}

function textile(g, w, h) {
  const img = g.getImageData(0, 0, w, h), d = img.data;
  for (let y = 0; y < h; y++) {
    const rowK = y % 3 === 0 ? -5 : 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, n = (Math.random() - 0.5) * 14 + rowK + (x % 3 === 0 ? -4 : 0);
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
  }
  g.putImageData(img, 0, 0);
}

// choose a look for a level
export function rugLook(level) {
  const r = rng(level * 7919 + 3);
  const rare = level >= 5 && r() < 0.14;
  const round = level % 3 === 0;
  const palette = rare ? pick(RARE_PALETTES, r) : PALETTES[(level * 5) % PALETTES.length];
  // every 3rd rug is round; rect rugs cycle through all rect styles in order
  let style = round ? 'mandala' : RECT_STYLES[(level - 1 - Math.floor(level / 3)) % RECT_STYLES.length];
  if (palette.rainbow && !round) style = 'waves';
  return { seed: level * 131 + 7, rare, round, palette, style };
}
export function drawRug(look, { textile: weave = true } = {}) {
  const R = rng(look.seed), P = look.palette;
  if (look.round) {
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); mandala(g, S, P, R); if (weave) textile(g, S, S); return c;
  }
  const w = 1024, h = 1536, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const borderKind = { persian: 'bloom', kilim: 'kilim', garden: 'bloom', patchwork: 'stars', waves: 'stars' }[look.style];
  const F = frame(g, w, h, P, R, borderKind);
  ({ persian, kilim, garden, patchwork, waves })[look.style](g, F, P, R);
  if (weave) textile(g, w, h);
  return c;
}
