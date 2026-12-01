// Game content: contaminants, tools, consumable tiers, shop, level generation.

// Every contaminant is a per-cell layer on the rug. Progress is measured by the
// AREA (m²) of cells where the layer is above its threshold.
export const DIRT = {
  dust:  { name: 'Пил',          icon: '🌫️', th: 0.10, how: ['vac'] },
  gum:   { name: 'Жуйка',        icon: '🍬', th: 0.10, how: ['freeze', 'scraper'] },
  mold:  { name: 'Пліснява',     icon: '🦠', th: 0.10, how: ['anti', 'scrub'] },
  oil:   { name: 'Олія',         icon: '🛢️', th: 0.08, how: ['degrease', 'rinse'] },
  emul:  { name: 'Розчинена олія', icon: '🟡', th: 0.08, how: ['rinse'], derived: true },
  wine:  { name: 'Вино',         icon: '🍷', th: 0.08, how: ['oxy', 'rinse'] },
  lift:  { name: 'Залишки вина', icon: '🌸', th: 0.08, how: ['rinse'], derived: true },
  grime: { name: 'Бруд',         icon: '🟫', th: 0.10, how: ['foam', 'scrub', 'rinse'] },
  foam:  { name: 'Піна',         icon: '🧼', th: 0.10, how: ['rinse'], process: true },
  water: { name: 'Вода',         icon: '💧', th: 0.12, how: ['squeegee'], process: true },
  fade:  { name: 'Тьмяність',    icon: '🎨', th: 0.08, how: ['color'] },
};
// order the checklist is shown in (also the "correct" cleaning order)
export const DIRT_ORDER = ['dust', 'gum', 'mold', 'oil', 'emul', 'wine', 'lift', 'grime', 'foam', 'water', 'fade'];

// which tool may "snap-finish" the last crumbs of a layer
export const REMOVERS = {
  dust: ['vac'], gum: ['scraper'], mold: ['scrub'], oil: ['degrease'], emul: ['rinse', 'scrub'], wine: ['oxy'],
  lift: ['rinse'], grime: ['scrub', 'rinse'], foam: ['rinse'], water: ['squeegee'], fade: ['color'],
};

export const TOOLS = {
  vac:      { name: 'Пилосос',       icon: '🌪️', kind: 'machine', r: 0.22, rate: 4.5, unlock: 1,
              tip: 'Знімає пил і засмоктує сміття' },
  freeze:   { name: 'Заморожувач',   icon: '🧊', kind: 'chem', r: 0.17, rate: 1.6, unlock: 6, spray: true,
              tip: 'Заморожує жуйку — тоді її можна зішкребти' },
  scraper:  { name: 'Шпатель',       icon: '🔪', kind: 'machine', r: 0.1, rate: 4, unlock: 6,
              tip: 'Збиває заморожену жуйку. Теплу — лише розмаже!' },
  anti:     { name: 'Антисептик',    icon: '🧴', kind: 'chem', r: 0.22, rate: 2.8, unlock: 8, spray: true,
              tip: 'Вбиває пліснявку — вона перестає рости. Потім зітри машиною' },
  degrease: { name: 'Знежирювач',    icon: '🧪', kind: 'chem', r: 0.2, rate: 2.6, unlock: 2, spray: true,
              tip: 'Розчиняє олію. Потім змий водою' },
  oxy:      { name: 'Плямовивідник', icon: '⚗️', kind: 'chem', r: 0.2, rate: 3.0, unlock: 4, spray: true,
              tip: 'Пирск на вино і зачекай — пляма спливе. Потім змий' },
  foam:     { name: 'Шампунь',       icon: '🧼', kind: 'chem', r: 0.27, rate: 5.5, unlock: 1, spray: true,
              tip: 'Вкрий брудні місця піною' },
  scrub:    { name: 'Машина',        icon: '🌀', kind: 'machine', r: 0.27, rate: 4.2, unlock: 1,
              tip: 'Відтирає бруд по піні' },
  rinse:    { name: 'Мийка',         icon: '💦', kind: 'machine', r: 0.25, rate: 4.8, unlock: 1, spray: true,
              tip: 'Змиває піну, розчинену олію і залишки плям' },
  squeegee: { name: 'Водозгін',      icon: '🧹', kind: 'machine', rx: 0.37, rz: 0.05, rate: 6.5, unlock: 1,
              tip: 'Зганяє воду з килима' },
  color:    { name: 'Відновлювач',   icon: '🌈', kind: 'chem', r: 0.28, rate: 4.5, unlock: 1, spray: true,
              tip: 'Повертає яскравість. Працює лише на чистому!' },
};
export const TOOL_ORDER = ['vac', 'freeze', 'scraper', 'anti', 'degrease', 'oxy', 'foam', 'scrub', 'rinse', 'squeegee', 'color'];

// consumable tiers for chemicals. Basic is unlimited, Pro/Ultra are bought in "seconds of spray".
export const TIERS = [
  { id: 'basic', name: 'Basic', power: 1.0, radius: 1.0, color: '#8a94a3' },
  { id: 'pro',   name: 'PRO',   power: 1.75, radius: 1.15, color: '#2f80ff', price: 22, secs: 25 },
  { id: 'ultra', name: 'ULTRA', power: 2.7, radius: 1.3, color: '#b03cff', price: 55, secs: 25 },
];

// Per-tool upgrades: each level makes that tool faster and a bit wider.
// Rugs grow with level, so tools must be upgraded to keep cleaning time sane.
export const TOOL_UP_MAX = 10;
export const toolUpCost = (id, l) => Math.round((TOOLS[id].kind === 'chem' ? 35 : 45) * Math.pow(1.5, l));
export const toolPowerMul = l => 1 + 0.32 * l;
export const toolRadiusMul = l => 1 + 0.07 * l;

// rug size in metres for a level: small at first, growing steadily
export function rugSize(level, round) {
  const W = Math.min(3.2, 1.2 + 0.11 * (level - 1));
  return round ? { W: W * 1.3, D: W * 1.3 } : { W, D: W * 1.5 };
}

// New contaminant types are introduced at these levels (intro card on first meet)
export const INTRO = {
  oil:  { level: 2, title: 'Пляма олії!', text: 'Спершу <b>🧪 Знежирювач</b>, потім <b>💦 змий</b>. Вода, шампунь чи машина по сирій олії — <b>розмажуть</b> її!' , gift: 'degrease' },
  wine: { level: 4, title: 'Пляма вина!', text: 'Пирсни <b>⚗️ Плямовивідник</b> і дай йому попрацювати, потім <b>💦 змий</b>. Не три і не лий воду на свіже вино — воно розповзеться.', gift: 'oxy' },
  gum:  { level: 6, title: 'Жуйки!', text: 'Спершу <b>🧊 заморозь</b>, потім збий <b>🔪 шпателем</b>. Теплу жуйку шпатель чи машина тільки розмажуть.', gift: 'freeze' },
  mold: { level: 8, title: 'Пліснява!', text: 'Вона <b>росте просто на очах</b>, поки жива. Спершу <b>🧴 антисептик</b>, потім зітри <b>🌀 машиною</b>. Вода, піна чи машина по живій плісняві <b>розносять спори</b>!', gift: 'anti' },
};

// Collection sets: complete a set once for a bonus
export const SETS = {
  styles:   { name: 'Усі стилі',      icon: '🧵', reward: 200 },
  palettes: { name: 'Усі палітри',    icon: '🎨', reward: 300 },
  rare:     { name: 'Рідкісні килими', icon: '✨', reward: 600 },
  stars:    { name: '10 килимів на ⭐⭐⭐', icon: '⭐', reward: 400, need: 10 },
};

export function levelPlan(level, r) {
  const oil = level >= 2 ? Math.min(4, 1 + Math.floor((level - 2) / 3) + (r() < 0.3 ? 1 : 0)) : 0;
  const wine = level >= 4 ? Math.min(4, 1 + Math.floor((level - 4) / 3) + (r() < 0.3 ? 1 : 0)) : 0;
  const gum = level >= 6 ? Math.min(7, 2 + Math.floor((level - 6) / 2)) : 0;
  const mold = level >= 8 ? Math.min(4, 1 + Math.floor((level - 8) / 3)) : 0;
  // after the intro levels, mix it up so not every rug has everything
  const mix = level >= 9;
  return {
    oil: mix && r() < 0.25 ? 0 : oil,
    wine: mix && r() < 0.25 ? 0 : wine,
    gum: mix && r() < 0.3 ? 0 : gum,
    mold: mix && r() < 0.3 ? 0 : mold,
    debris: Math.min(36, 8 + level * 2),
    coins: 3 + Math.min(5, Math.floor(level / 2)),
    dirt: Math.min(1, 0.55 + level * 0.04),
  };
}
export function levelPay(level, plan, rare, area) {
  const base = 30 + area * 16 + level * 6 + (plan.oil + plan.wine) * 12 + plan.gum * 5 + plan.mold * 15;
  return Math.round(base * (rare ? 2 : 1));
}
// "par" time for the speed star scales with area / tool levels implicitly
export const parTime = (area, plan) => Math.round(35 + area * 24 + (plan.oil + plan.wine) * 10 + plan.gum * 5 + plan.mold * 12);
