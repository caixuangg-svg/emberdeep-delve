// Staged screenshot scenes (?shot=title|combat|boss|victory). Each stages a real game
// state — the same renderer and rules as live play — then the page paints it twice
// and sets window.__shotReady.
import { startRun, loadFloor } from './game.js';
import { spawnRoomMonsters } from './monsters.js';
import { makeBoss, startBoss } from './boss.js';
import { spawnParticles, addFloater } from './fx.js';

function roomCenter(room) { return { x: room.x + room.w / 2, y: room.y + room.h / 2 }; }

export function stageShot(name, G) {
  if (name === 'combat') return stageCombat(G);
  if (name === 'boss') return stageBoss(G);
  if (name === 'victory') return stageVictory(G);
  return stageTitle(G);
}

function stageTitle(G) {
  loadFloor(G, 1, true);
  G.screen = 'title';
  const ent = G.level.rooms[G.level.entranceId];
  const c = roomCenter(ent);
  G.player.x = c.x; G.player.y = c.y - 20;
  G.demoRats = [
    { x: c.x - 140, y: c.y + 40, r: 14, ph: 0, dir: 1 },
    { x: c.x + 140, y: c.y + 40, r: 14, ph: 2, dir: -1 },
  ];
  for (let i = 0; i < 5; i++) G.drops.push({ kind: 'gold', x: c.x - 80 + i * 40, y: c.y + 90, value: 3, t: i });
  G.cam.x = Math.max(0, c.x - 640); G.cam.y = Math.max(0, c.y - 360);
  return G;
}

function stageCombat(G) {
  startRun(G);
  loadFloor(G, 2);
  G.screen = 'play';
  const room = G.level.rooms.find(r => r.kind === 'combat' && r.spawnPlan.length >= 5) || G.level.rooms.find(r => r.kind === 'combat');
  const c = roomCenter(room);
  const p = G.player;
  p.x = c.x - 160; p.y = c.y + 60; p.hp = 78; p.facing = -0.6;
  p.weapons = [{ id: 'pick', level: 2 }, { id: 'crossbow', level: 1 }];
  p.sel = 1;
  p.items = [{ id: 'potion', count: 2 }, { id: 'bomb', count: 1 }, null];
  G.gold = 128; G.kills = 12; G.score = 2450; G.time = 342;
  room.spawned = true; room.visited = true;
  spawnRoomMonsters(G, room);
  for (const m of room.monsters) { m.active = true; m.spawnT = 0; }
  // stage 5 monsters around the player per the storyboard
  const spots = [
    { type: 'rat', dx: -60, dy: -70 }, { type: 'rat', dx: 60, dy: 90 },
    { type: 'bat', dx: 200, dy: -180 }, { type: 'stone', dx: 330, dy: -30 },
    { type: 'slime', dx: 120, dy: -120 },
  ];
  room.monsters.forEach((m, i) => {
    const s = spots[i % spots.length];
    m.type = s.type; m.x = c.x + s.dx; m.y = c.y + s.dy;
    m.hp = Math.round(m.maxHp * (0.5 + (i % 3) * 0.2));
  });
  // a bat fireball mid-flight + a fresh hit on a rat
  G.eprojectiles.push({ x: c.x + 180, y: c.y - 140, vx: -140, vy: 120, r: 6, dmg: 10, color: '#FF6B35', life: 3, from: 'bat' });
  const rat = room.monsters.find(m => m.type === 'rat');
  if (rat) { addFloater(G, rat.x, rat.y - 26, '12', '#FFFFFF', 14); spawnParticles(G, rat.x, rat.y, '#FFC53D', 5, 120, 0.3, 2); }
  G.drops.push(
    { kind: 'gold', x: c.x - 40, y: c.y + 120, value: 5, t: 0 },
    { kind: 'gold', x: c.x + 10, y: c.y + 130, value: 4, t: 1 },
    { kind: 'gold', x: c.x + 60, y: c.y + 110, value: 3, t: 2 },
    { kind: 'potion', x: c.x + 100, y: c.y + 120, t: 0 },
  );
  // minimap: 4 rooms explored, this one current
  let n = 0;
  for (const r of G.level.rooms) { if (r.id === room.id) { r.visited = true; continue; } if (n < 3) { r.visited = true; r.cleared = true; n++; } }
  G.currentRoomId = room.id;
  G.cam.x = Math.max(0, Math.min(p.x - 640, G.level.tw * 40 - 1280));
  G.cam.y = Math.max(0, Math.min(p.y - 360, G.level.th * 40 - 720));
  return G;
}

function stageBoss(G) {
  startRun(G);
  loadFloor(G, 3);
  G.screen = 'play';
  const br = G.level.rooms[G.level.bossRoomId];
  const c = roomCenter(br);
  const b = G.boss;
  b.x = c.x; b.y = c.y - 80;
  b.active = true; b.introT = 0; b.riseT = 0;
  b.hp = 240; b.stagger = 1.2; // 40% hp, mid weak-point window
  b.state = 'idle';
  G.shockwaves.push({ x: b.x, y: b.y + 30, r: 80, maxR: 120, t: 0.2, dur: 0.5, dmg: 12, hit: true });
  const p = G.player;
  p.x = c.x - 300; p.y = c.y + 170; p.hp = 45; p.facing = -0.5;
  p.weapons = [{ id: 'pick', level: 1 }, { id: 'crossbow', level: 1 }];
  p.items = [{ id: 'flask', count: 3, level: 2 }, { id: 'bigPotion', count: 1 }, null];
  p.sel = 2;
  G.gold = 203; G.kills = 31; G.score = 5210; G.time = 896;
  br.visited = true;
  G.currentRoomId = br.id;
  // flask explosion at the boss's feet + crit + weak point text
  spawnParticles(G, b.x - 60, b.y + 60, '#FF6B35', 15, 200, 0.5, 4);
  addFloater(G, b.x - 40, b.y - 60, '50', '#FFC53D', 18);
  addFloater(G, b.x, b.y - 78, '弱点！', '#FFC53D', 18);
  // two rats crawling out of cracks
  for (const [dx, dy] of [[180, 130], [260, 180]]) {
    const m = { type: 'rat', name: '矿鼠', x: b.x + dx, y: b.y + dy, r: 14, hp: 30, maxHp: 30, dmg: 8, speed: 120, atkCd: 0.8, atkTimer: 0, elite: false, flashT: 0, spawnT: 0.2, active: true, dead: false, dyingT: 0, hopT: 0, hopPhase: 0, hopDir: 0, state: 'approach', stateT: 0, chargeAng: 0, charged: false, wingPh: 0, kbMul: 1, roomId: br.id };
    G.monsters.push(m); br.monsters.push(m);
  }
  G.drops.push({ kind: 'bigPotion', x: c.x - 200, y: c.y + 220, t: 0 });
  G.cam.x = Math.max(0, Math.min(c.x - 640, G.level.tw * 40 - 1280));
  G.cam.y = Math.max(0, Math.min(c.y - 360, G.level.th * 40 - 720));
  return G;
}

function stageVictory(G) {
  startRun(G);
  loadFloor(G, 3);
  const br = G.level.rooms[G.level.bossRoomId];
  const c = roomCenter(br);
  const p = G.player;
  p.x = c.x; p.y = c.y + 40; p.hp = p.maxHp;
  p.weapons = [{ id: 'pick', level: 3 }, { id: 'crossbow', level: 2 }];
  G.level.portal.active = true;
  G.boss = makeBoss(c.x, c.y - 80); G.boss.dead = true; G.boss.active = false;
  for (const r of G.level.rooms) { r.visited = true; r.cleared = true; }
  G.currentRoomId = br.id;
  for (let i = 0; i < 10; i++) G.drops.push({ kind: 'gold', x: c.x - 200 + i * 44, y: c.y + 150 + (i % 2) * 24, value: 5, t: i * 0.3 });
  G.drops.push({ kind: 'weapon', x: c.x + 220, y: c.y + 150, weaponId: 'crossbow', level: 3, t: 0 });
  G.time = 1112; G.kills = 47; G.stats.gold = 312; G.gold = 312; G.score = 8450;
  G.screen = 'victory';
  G.cam.x = Math.max(0, Math.min(c.x - 640, G.level.tw * 40 - 1280));
  G.cam.y = Math.max(0, Math.min(c.y - 360, G.level.th * 40 - 720));
  return G;
}
