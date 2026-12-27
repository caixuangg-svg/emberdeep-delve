// Boss: 熔核巨像 Molten Colossus. 4-attack loop, summons, enrage, stagger weak-point,
// staged dying sequence (REVIEW P1-3 / DESIGN 13.1): 0.8s dying -> rocks -> loot.
import { BOSS, dist, clamp } from './config.js';
import { moveCircle, hasLineOfSight } from './map.js';
import { damagePlayer } from './player.js';
import { spawnParticles, spawnRing, shake, addFloater } from './fx.js';
import { sfx } from './audio.js';
import { makeMonster } from './monsters.js';

export function makeBoss(x, y) {
  return {
    isBoss: true, type: 'boss', name: BOSS.name, x, y, r: BOSS.r, w: 90, h: 110,
    hp: BOSS.hp, maxHp: BOSS.hp, active: false, dead: false, dying: false, dyingT: 0,
    introT: 0, state: 'idle', stateT: 0, fireTimer: 3, fireLeft: 0, fireAim: 0,
    slamCount: 0, stagger: 0, enraged: false, nextSummonAt: BOSS.hp - BOSS.summonEvery,
    flashT: 0, crackSeed: (x * 7 + y * 13) % 100, emberT: 0, riseT: 0,
  };
}
export function startBoss(G) {
  const b = G.boss;
  b.active = true; b.introT = 1.0; b.riseT = 0.6;
  sfx('boss'); shake(G, 8, 0.3);
  spawnParticles(G, b.x, b.y + 40, '#8A8A8A', 10, 120, 0.6, 4);
  G.msg = { text: '熔核巨像 苏醒了！', t: 2, color: '#FF6B35' };
}

export function updateBoss(G, dt) {
  const b = G.boss, p = G.player;
  if (!b || b.dead || !b.active) return;
  if (b.dying) {
    b.dyingT -= dt;
    b.flashT = 0.1;
    if (G.rng.next() < dt * 30) spawnParticles(G, b.x + G.rng.range(-40, 40), b.y + G.rng.range(-50, 50), '#FF6B35', 3, 160, 0.5, 4);
    if (b.dyingT <= 0) finishBossDeath(G);
    return;
  }
  if (b.flashT > 0) b.flashT -= dt;
  if (b.stagger > 0) b.stagger -= dt;
  // shockwaves always advance, even mid-attack
  for (const w of G.shockwaves) {
    w.t += dt; w.r = 30 + (w.maxR - 30) * (w.t / w.dur);
    if (!w.hit && !p.dead && Math.abs(dist(p.x, p.y, w.x, w.y) - w.r) < 24) { w.hit = true; damagePlayer(G, w.dmg, w.x, w.y); }
  }
  G.shockwaves = G.shockwaves.filter(w => w.t < w.dur);
  if (b.introT > 0) { b.introT -= dt; return; } // rising from the crack, cannot hurt the player
  if (!b.enraged && b.hp < b.maxHp * 0.3) { b.enraged = true; G.msg = { text: '熔核巨像 狂暴了！', t: 2, color: '#E5484D' }; }
  // summons: every 150 hp lost -> 2 rats + 1 bat
  if (b.hp <= b.nextSummonAt) {
    b.nextSummonAt -= BOSS.summonEvery;
    for (const t of ['rat', 'rat', 'bat']) {
      const m = makeMonster(t, b.x + G.rng.range(-100, 100), b.y + G.rng.range(-60, 60), G.floor, false, G.rng);
      m.roomId = G.level.bossRoomId; m.active = true; m.spawnT = 0.5;
      G.monsters.push(m);
      const room = G.level.rooms[m.roomId]; if (room) room.monsters.push(m);
    }
    spawnParticles(G, b.x, b.y + 40, '#FF6B35', 10, 100, 0.5, 3);
    sfx('warn');
  }
  // ember particles drift up once a second
  b.emberT -= dt;
  if (b.emberT <= 0) { b.emberT = 0.4; spawnParticles(G, b.x + G.rng.range(-35, 35), b.y + 40, '#FFB703', 2, 20, 1, 2); }
  const d = dist(b.x, b.y, p.x, p.y);
  const atkMul = b.enraged ? 1.4 : 1;
  b.fireTimer -= dt * atkMul;
  if (b.fireLeft > 0) {
    b.stateT -= dt;
    if (b.stateT <= 0) {
      b.fireLeft--;
      b.stateT = 0.28;
      const a = Math.atan2(p.y - b.y, p.x - b.x);
      G.eprojectiles.push({ x: b.x, y: b.y - 10, vx: Math.cos(a) * 180, vy: Math.sin(a) * 180, r: 10, dmg: BOSS.fireDmg, color: '#FF6B35', life: 4, from: 'boss' });
      sfx('shoot');
      if (b.fireLeft === 0) b.state = 'idle';
    }
    return;
  }
  if (b.state === 'slamWindup') {
    b.stateT -= dt;
    if (b.stateT <= 0) {
      b.state = 'slam';
      sfx('slam'); shake(G, 8, 0.4);
      G.shockwaves.push({ x: b.x, y: b.y + 30, r: 30, maxR: 120, t: 0, dur: 0.5, dmg: BOSS.waveDmg, hit: false });
      spawnParticles(G, b.x, b.y + 50, '#FF6B35', 12, 180, 0.5, 4);
      spawnRing(G, b.x, b.y + 30, '#FF7A29', 120);
      if (d < 130 && !p.dead) damagePlayer(G, BOSS.slamDmg, b.x, b.y);
      b.slamCount++;
      b.stagger = 1.5; // weak-point window: core hits x2
      addFloater(G, b.x, b.y - 70, '弱点！', '#FFC53D', 18);
      b.state = 'idle';
      if (b.enraged && b.slamCount % 2 === 0) { /* enraged: second slam follows quickly */ b.stateT = 0.3; b.state = 'slamWindup'; }
    }
    return;
  }
  if (b.state === 'idle') {
    if (d < 150) { b.state = 'slamWindup'; b.stateT = 0.6 / atkMul; return; }
    if (b.fireTimer <= 0) { b.fireTimer = BOSS.fireCd; b.fireLeft = 3; b.stateT = 0; return; }
    // slow stalk toward the player
    const a = Math.atan2(p.y - b.y, p.x - b.x);
    moveCircle(G.level, b, b.r, Math.cos(a) * 40 * dt, Math.sin(a) * 40 * dt);
  }
}

export function damageBoss(G, dmg) { // entry from dealDamage via killMonster guard
  const b = G.boss;
  if (!b || b.dead || b.dying) return;
  if (b.hp <= 0) {
    b.dying = true; b.dyingT = 0.8; b.stagger = 0;
    G.slowmo = 0.5; // 0.5s slow motion (time scale 0.3)
    shake(G, 6, 0.5);
    spawnParticles(G, b.x, b.y, '#FF6B35', 20, 200, 0.6, 4);
  }
}

function finishBossDeath(G) {
  const b = G.boss;
  b.dead = true; b.active = false;
  // rocks with gravity bounce
  for (let i = 0; i < 12; i++) G.rocks.push({ x: b.x + G.rng.range(-35, 35), y: b.y + G.rng.range(-45, 45), vx: G.rng.range(-100, 100), vy: -120 - G.rng.range(0, 120), s: 12 + G.rng.range(0, 8), t: 0 });
  spawnParticles(G, b.x, b.y, '#FFB703', 30, 260, 0.8, 3);
  // clear leftover boss fireballs and lava so the dead boss cannot kill (REVIEW P2-19)
  G.eprojectiles = []; G.lavaPools = [];
  G.drops.push({ kind: 'heart', x: b.x, y: b.y + 20, t: 0 });
  G.drops.push({ kind: 'gold', x: b.x - 30, y: b.y + 30, value: 50, t: 0 });
  G.drops.push({ kind: 'weapon', x: b.x + 30, y: b.y + 30, weaponId: G.rng.pick(['pick', 'crossbow', 'flask']), level: 2, t: 0 });
  G.score += 2000;
  // boss room doors open once dying is done
  for (const d of G.level.doors) if (d.room === G.level.bossRoomId) d.open = true;
  const room = G.level.rooms[G.level.bossRoomId];
  if (room) room.cleared = true;
  sfx('victory');
  G.msg = { text: '熔核巨像 被击败了！拾取余烬之心！', t: 3, color: '#FFC53D' };
}
