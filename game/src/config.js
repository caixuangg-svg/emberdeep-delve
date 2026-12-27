// Emberdeep Delve 《烬渊探险》 — constants. All numbers from DESIGN.md appendix.
export const W = 1280, H = 720, TILE = 40;
export const ROOM_W = 640, ROOM_H = 480, BOSS_W = 960, BOSS_H = 720, CORR = 120;
export const FLOORS = [
  { name: '浅层矿道', en: 'The Shallow Shafts', rooms: 6, dmgMul: 1.0, hpMul: 1.0, light: 260, tip: '矿道还亮着，小心矿鼠。' },
  { name: '晶簇洞窟', en: 'The Shard Caverns', rooms: 8, dmgMul: 1.25, hpMul: 1.3, light: 230, tip: '晶簇会发光，尖刺也会。' },
  { name: '烬渊之心', en: 'The Ember Heart', rooms: 9, dmgMul: 1.5, hpMul: 1.6, light: 200, tip: '熔核巨像在下面等着你。' },
];
export const PLAYER = { speed: 180, sprint: 300, hp: 100, stamina: 100, r: 16, sprintCost: 40, staminaRegen: 25 };
// Weapon defs: id, name, kind(melee|ranged|thrown), dmg, rate(sec per attack), range, arc(rad), speed, radius
export const WEAPONS = {
  pick:     { id: 'pick', name: '旧矿镐', kind: 'melee', dmg: 18, rate: 0.45, range: 70, arc: Math.PI / 2, color: '#9AA0A6', short: '镐' },
  crossbow: { id: 'crossbow', name: '短弩', kind: 'ranged', dmg: 12, rate: 0.35, range: 420, speed: 520, color: '#C0C0C0', short: '弩' },
  flask:    { id: 'flask', name: '火油瓶', kind: 'thrown', dmg: 25, edge: 12, rate: 1.1, range: 260, radius: 80, color: '#7AC74F', short: '瓶' },
};
export const MONSTERS = {
  rat:    { name: '矿鼠', hp: 30, dmg: 8, speed: 120, r: 14, atkCd: 0.8, color: '#8A7B6B', gold: [2, 4], goldP: 0.5 },
  stone:  { name: '石皮傀儡', hp: 90, dmg: 16, speed: 55, r: 19, atkCd: 1.2, color: '#7D7D8A', gold: [5, 8], goldP: 0.7, kbMul: 0.5 },
  bat:    { name: '火蝠', hp: 25, dmg: 10, speed: 90, r: 11, atkCd: 2.2, color: '#6C4A8A', gold: [3, 5], goldP: 0.5, fly: true },
  slime:  { name: '晶簇史莱姆', hp: 45, dmg: 10, speed: 90, r: 16, atkCd: 1.0, color: '#4FD1C5', gold: [3, 6], goldP: 0.6 },
  mini:   { name: '小史莱姆', hp: 12, dmg: 5, speed: 140, r: 9, atkCd: 0.8, color: '#4FD1C5', gold: [1, 2], goldP: 0.4 },
  beetle: { name: '冲锋甲虫', hp: 55, dmg: 18, speed: 60, r: 15, atkCd: 1.0, color: '#A83232', gold: [4, 7], goldP: 0.6 },
};
export const GEAR = {
  armor:  { name: '铁甲碎片', desc: '防御 +5', color: '#9AA0A6' },
  boots:  { name: '冲锋靴', desc: '移速 +15%', color: '#8A5A2B' },
  lamp:   { name: '提灯油', desc: '光照 +20%', color: '#FFC53D' },
  amulet: { name: '晶簇护符', desc: '生命上限 +20', color: '#4FD1C5' },
};
export const ITEMS = {
  potion:    { name: '小血瓶', heal: 30, price: 20, color: '#E5484D' },
  bigPotion: { name: '大血瓶', heal: 70, price: 45, color: '#E5484D' },
  bomb:      { name: '炸弹', dmg: 40, radius: 90, price: 15, color: '#2B2B2B' },
};
export const BOSS = { name: '熔核巨像', hp: 600, r: 48, slamDmg: 25, waveDmg: 12, fireDmg: 14, fireCd: 3, summonEvery: 150 };
export const SHOP = { potion: 20, bomb: 15, weapon: 60 };
export const CRIT = 0.1;
export const BEST_KEY = 'emberdeep.best';
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
