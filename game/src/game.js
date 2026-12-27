// Game state machine: screens, floor flow, room lock/clear, camera, shop/pause.
// Pure logic (no DOM); main.js wires input + canvas, Node sims drive stepGame directly.
import { FLOORS, W, H, clamp } from './config.js';
import { createRandom } from './random.js';
import { generateFloor, roomAt, moveCircle, circleHitsSolid } from './map.js';
import { makePlayer, updatePlayer, healPlayer } from './player.js';
import { spawnRoomMonsters, updateMonsters } from './monsters.js';
import { makeBoss, startBoss, updateBoss } from './boss.js';
import { playerAttack, updateProjectiles } from './weapons.js';
import { updateDrops, doInteract, useSelectedItem, buyShopItem, nearestInteractable } from './items.js';
import { updateFx } from './fx.js';
import { sfx, startMusic, stopMusic, setMusicBoss, setVolume } from './audio.js';
import { readBest, saveBest } from './save.js';

export function createGame(seed) {
  const G = {
    seed, rng: createRandom(seed), screen: 'title', floor: 1, level: null,
    player: null, monsters: [], boss: null, projectiles: [], eprojectiles: [],
    lavaPools: [], shockwaves: [], rocks: [], particles: [], rings: [], floaters: [], drops: [],
    gold: 0, kills: 0, score: 0, time: 0, stats: { gold: 0 },
    cam: { x: 0, y: 0 }, shake: { t: 0, mag: 0 }, hurtFlash: 0, slowmo: 0,
    mapMode: 0, msg: null, currentRoomId: -1, introT: 0, deathShown: false,
    demoRats: [], best: readBest(), volume: 0.5, shopSel: 0, interact: null,
  };
  loadFloor(G, 1, true);
  // title backdrop: player idle in the entrance room, two rats wandering
  const ent = G.level.rooms[G.level.entranceId];
  G.demoRats = [
    { x: ent.x + ent.w / 2 - 140, y: ent.y + ent.h / 2 + 40, r: 14, ph: 0, dir: 1 },
    { x: ent.x + ent.w / 2 + 140, y: ent.y + ent.h / 2 + 40, r: 14, ph: 2, dir: -1 },
  ];
  return G;
}

export function loadFloor(G, n, first = false) {
  G.floor = n;
  G.level = generateFloor(n, G.seed + n * 1000);
  G.monsters = []; G.projectiles = []; G.eprojectiles = []; G.lavaPools = [];
  G.shockwaves = []; G.rocks = []; G.drops = []; G.boss = null;
  const ent = G.level.rooms[G.level.entranceId];
  const px = ent.x + ent.w / 2, py = ent.y + ent.h / 2;
  if (!G.player || first) G.player = makePlayer(px, py);
  else { G.player.x = px; G.player.y = py; G.player.dead = false; G.player.deathT = 0; G.player.hurtT = 0; }
  if (n === 3) {
    const br = G.level.rooms[G.level.bossRoomId];
    G.boss = makeBoss(br.x + br.w / 2, br.y + br.h / 2 - 60);
  }
  G.currentRoomId = ent.id; ent.visited = true;
  G.cam.x = clamp(px - W / 2, 0, Math.max(0, G.level.tw * 40 - W));
  G.cam.y = clamp(py - H / 2, 0, Math.max(0, G.level.th * 40 - H));
  G.introT = 1.8;
  // NB: loadFloor does NOT set the screen — the caller does. (createGame used to
  // inherit 'intro' from here and the title screen was skipped on load.)
  setMusicBoss(n === 3);
}

export function startRun(G) {
  G.gold = 0; G.kills = 0; G.score = 0; G.time = 0; G.stats = { gold: 0 };
  G.player = null; G.mapMode = 0;
  loadFloor(G, 1, true);
  G.screen = 'intro';
  startMusic(false);
}

export function toTitle(G) {
  G.screen = 'title';
  G.gold = 0; G.kills = 0; G.score = 0; G.time = 0; // P2-18: stale HUD numbers cleared
  stopMusic(); // P2-28
  loadFloor(G, 1, true);
  const ent = G.level.rooms[G.level.entranceId];
  G.demoRats = [
    { x: ent.x + ent.w / 2 - 140, y: ent.y + ent.h / 2 + 40, r: 14, ph: 0, dir: 1 },
    { x: ent.x + ent.w / 2 + 140, y: ent.y + ent.h / 2 + 40, r: 14, ph: 2, dir: -1 },
  ];
}

function openRoomDoors(G, room) {
  let changed = false;
  for (const d of G.level.doors) if (d.room === room.id && !d.open) { d.open = true; changed = true; }
  if (changed) { sfx('door'); }
  return changed;
}
function closeRoomDoors(G, room) {
  for (const d of G.level.doors) if (d.room === room.id) d.open = false;
  sfx('door');
  G.shake = { t: 0.15, mag: 3 };
  // A door can shut on someone standing in the doorway: nudge them toward the room
  // centre until free, so nobody is left wedged inside a solid door tile.
  const L = G.level, cx = room.x + room.w / 2, cy = room.y + room.h / 2;
  const fix = (e) => {
    if (!e || e.dead || !circleHitsSolid(L, e.x, e.y, e.r)) return;
    for (let i = 0; i < 30; i++) {
      const d = Math.max(1, Math.hypot(cx - e.x, cy - e.y));
      e.x += (cx - e.x) / d * 4; e.y += (cy - e.y) / d * 4;
      if (!circleHitsSolid(L, e.x, e.y, e.r)) return;
    }
  };
  fix(G.player);
  for (const m of room.monsters) if (m.active) fix(m);
}

function onEnterRoom(G, room) {
  room.visited = true;
  if (room.kind === 'boss' && G.boss && !G.boss.active && !G.boss.dead) {
    closeRoomDoors(G, room);
    startBoss(G);
    return;
  }
  if (room.kind === 'combat' && !room.cleared && !room.spawned) {
    room.spawned = true;
    spawnRoomMonsters(G, room);
    for (const m of room.monsters) m.active = true;
    closeRoomDoors(G, room);
    G.msg = { text: '铁栅栏落下了！清理房间！', t: 1.5, color: '#FFC53D' };
  }
}

function finishRun(G, won) {
  if (won) {
    G.screen = 'victory';
    G.score += Math.max(0, 5000 - Math.floor(G.time) * 5);
    saveBest(G.score, G.time); // P2-22: best time only on victory
    sfx('victory');
  } else {
    G.screen = 'gameover';
    saveBest(G.score, null);
  }
  stopMusic();
  G.best = readBest();
}

export function stepGame(G, a, dt) {
  // slow motion (boss death)
  if (G.slowmo > 0) { G.slowmo -= dt; dt *= 0.3; }
  if (G.hurtFlash > 0) G.hurtFlash -= dt;
  if (G.msg && G.msg.t > 0) G.msg.t -= dt;
  const p = G.player;

  if (G.screen === 'title') {
    for (const r of G.demoRats) {
      r.ph += dt;
      r.x += Math.sin(r.ph * 0.7) * 12 * dt * r.dir;
      if (G.rng.next() < dt * 0.2) r.dir *= -1;
    }
    if (a.confirmP) startRun(G);
    return;
  }
  if (G.screen === 'intro') {
    G.introT -= dt;
    updateFx(G, dt);
    if (G.introT <= 0) G.screen = 'play';
    return;
  }
  if (G.screen === 'pause') {
    if (a.pauseP || a.confirmP) { G.screen = 'play'; }
    if (a.restartP) startRun(G);
    if (a.titleP) toTitle(G);
    return;
  }
  if (G.screen === 'shop') {
    if (a.pauseP || a.interactP) { G.screen = 'play'; return; } // P1-2 fix lives in main.js (actions cleared on switch)
    if (a.buy1P) buyShopItem(G, 0);
    if (a.buy2P) buyShopItem(G, 1);
    if (a.buy3P) buyShopItem(G, 2);
    return;
  }
  if (G.screen === 'gameover' || G.screen === 'victory') {
    if (a.restartP || a.confirmP) startRun(G);
    if (a.titleP) toTitle(G);
    updateFx(G, dt);
    return;
  }
  if (G.screen !== 'play') return;

  // --- play ---
  G.time += dt;
  if (a.pauseP) { G.screen = 'pause'; return; }
  if (a.mapP) G.mapMode = (G.mapMode + 1) % 3;
  // weapon / item selection: capture sel before this tick so pressing 2 and 3
  // in the same frame cannot reset the item selection back to slot 0
  const prevSel = p.sel;
  if (a.slot1P) { p.sel = 0; }
  if (a.slot2P) { p.sel = 1; }
  if (a.slot3P) { if (prevSel !== 2) { p.sel = 2; p.itemSel = 0; } else p.itemSel = (p.itemSel + 1) % 3; }
  if (a.useP) useSelectedItem(G);
  // Aim is recomputed from THIS tick's mouse position before attacking: when a monster
  // is on top of the player, a one-tick-old facing flips 180deg and melee whiffs.
  p.facing = Math.atan2(a.my - (p.y - G.cam.y), a.mx - (p.x - G.cam.x));
  if (a.attack) playerAttack(G);
  if (a.interactP) {
    const res = doInteract(G);
    if (res) {
      if (res.type === 'descend') { G.score += 500; sfx('stairs'); loadFloor(G, G.floor + 1); G.screen = 'intro'; return; }
      if (res.type === 'victory') { finishRun(G, true); return; }
      if (res.type === 'shop') { G.screen = 'shop'; return; }
    }
  }

  updatePlayer(G, a, dt);
  updateMonsters(G, dt);
  if (G.boss) updateBoss(G, dt);
  updateProjectiles(G, dt);
  updateDrops(G, dt);
  updateFx(G, dt);
  // rocks (boss death debris) with gravity bounce
  for (const r of G.rocks) {
    r.vy += 500 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.t += dt;
    if (r.y > G.boss.y + 90) { r.y = G.boss.y + 90; r.vy *= -0.4; r.vx *= 0.7; }
  }
  G.rocks = G.rocks.filter(r => r.t < 3);

  // room tracking
  const room = roomAt(G.level, p.x, p.y);
  if (room && room.id !== G.currentRoomId) {
    G.currentRoomId = room.id;
    onEnterRoom(G, room);
  }
  // cleared room -> gates rise
  if (room && room.cleared && (room.kind === 'combat' || room.kind === 'boss')) {
    if (openRoomDoors(G, room)) G.msg = { text: '房间清理完毕！', t: 1.2, color: '#5BC85B' };
  }
  // camera
  const L = G.level;
  G.cam.x = clamp(p.x - W / 2, 0, Math.max(0, L.tw * 40 - W));
  G.cam.y = clamp(p.y - H / 2, 0, Math.max(0, L.th * 40 - H));
  // death -> game over after the 0.8s fall
  if (p.dead && p.deathT > 0.8) finishRun(G, false);
}
