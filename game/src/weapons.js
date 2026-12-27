// Weapons, projectiles, explosions, damage numbers, drops. Fixes from REVIEW:
// P1-1 knockback walks moveCircle (never into walls); P2-6 boss core x2 only within 24px of
// centre during stagger; P2-7 melee arc exactly 90deg; P2-8 flask/bomb stop at walls + LOS;
// P2-10 crit shows "暴击！"; P2-12 death shrink via dyingT.
import { WEAPONS, MONSTERS, ITEMS, CRIT, dist, angDiff, clamp } from './config.js';
import { moveCircle, pointSolid, hasLineOfSight } from './map.js';
import { spawnParticles, spawnRing, addFloater, shake } from './fx.js';
import { sfx } from './audio.js';
import { makeMonster } from './monsters.js';
import { damagePlayer } from './player.js';
import { damageBoss } from './boss.js';

export function weaponStats(w) {
  const d = WEAPONS[w.id];
  return { ...d, dmg: Math.round(d.dmg * (1 + 0.4 * (w.level - 1))), rate: d.rate / (1 + 0.15 * (w.level - 1)) };
}
export function activeWeapon(G) {
  const p = G.player;
  if (p.sel === 2) { const it = p.items[p.itemSel]; if (it && it.id === 'flask') return { ...weaponStats({ id: 'flask', level: it.level || 1 }), fromItem: true }; return null; }
  return weaponStats(p.weapons[p.sel]);
}

export function dealDamage(G, target, raw, hx, hy, opts = {}) {
  if (!target || target.dead || target.dyingT > 0) return 0;
  if (target.isBoss && target.dying) return 0;
  let dmg = raw, crit = false;
  if (G.rng.chance(CRIT)) { dmg *= 2; crit = true; }
  // Boss core weak point: only hits within 24px of the boss centre during stagger count x2 (P2-6)
  if (target.isBoss && target.stagger > 0 && hx !== undefined && dist(hx, hy, target.x, target.y) < 24) dmg *= 2;
  dmg = Math.round(dmg);
  target.hp -= dmg;
  target.flashT = 0.1;
  spawnParticles(G, hx ?? target.x, hy ?? target.y, crit ? '#FFC53D' : '#FFFFFF', crit ? 10 : 5, 120, 0.3, 2);
  if (crit) addFloater(G, target.x, target.y - target.r - 18, '暴击！' + dmg, '#FFC53D', 18);
  else addFloater(G, target.x, target.y - target.r - 10, String(dmg), '#FFFFFF', 14);
  sfx('hit', crit);
  // knockback with collision (P1-1); stonehide halves it to 5px
  if (hx !== undefined && target.type !== 'boss') {
    const d = Math.max(1, dist(hx, hy, target.x, target.y));
    const kb = 10 * (target.kbMul ?? 1);
    moveCircle(G.level, target, target.r, (target.x - hx) / d * kb, (target.y - hy) / d * kb);
  }
  if (target.hp <= 0) {
    if (target.isBoss) { damageBoss(G); return dmg; }
    killMonster(G, target);
  }
  return dmg;
}

export function killMonster(G, m) {
  if (m.dead || m.dyingT > 0) return;
  if (m.isBoss) return; // boss death is a staged sequence in boss.js
  m.dyingT = 0.2; m.hp = 0;
  G.kills++; G.score += 50;
  spawnParticles(G, m.x, m.y, MONSTERS[m.type].color, 8, 140, 0.4, 3);
  spawnRing(G, m.x, m.y, MONSTERS[m.type].color, 40);
  sfx('die');
  // slime splits into 2 minis
  if (m.type === 'slime') {
    for (let i = 0; i < 2; i++) {
      const mini = makeMonster('mini', m.x + (i ? 18 : -18), m.y, G.floor, false, G.rng);
      mini.roomId = m.roomId; mini.active = true; mini.spawnT = 0;
      G.monsters.push(mini);
      const room = G.level.rooms[m.roomId]; if (room) room.monsters.push(mini);
    }
  }
  dropLoot(G, m);
  const room = G.level.rooms[m.roomId];
  if (room && room.monsters.every(x => x.dead || x.dyingT > 0)) room.cleared = true;
}

function dropLoot(G, m) {
  const def = MONSTERS[m.type], rng = G.rng;
  if (rng.chance(def.goldP)) {
    const v = rng.int(def.gold[0], def.gold[1]);
    G.drops.push({ kind: 'gold', x: m.x, y: m.y, value: v, t: 0 });
  }
  if (m.elite) {
    G.drops.push({ kind: 'weapon', x: m.x + 20, y: m.y, weaponId: rng.pick(['pick', 'crossbow', 'flask']), level: 1, t: 0 });
    G.drops.push({ kind: 'gold', x: m.x - 20, y: m.y, value: rng.int(10, 15), t: 0 });
    if (G.floor === 2) G.drops.push({ kind: 'key', x: m.x, y: m.y + 22, t: 0 });
    return;
  }
  const roll = rng.next();
  if (m.type === 'rat' && roll < 0.15) G.drops.push({ kind: 'potion', x: m.x, y: m.y + 16, t: 0 });
  else if (m.type === 'stone' && roll < 0.2) G.drops.push({ kind: 'gear', gearId: 'armor', x: m.x, y: m.y + 16, t: 0 });
  else if (m.type === 'bat' && roll < 0.15) G.drops.push({ kind: 'gear', gearId: 'lamp', x: m.x, y: m.y + 16, t: 0 }); // P2-3: lamp oil now drops
  else if (m.type === 'slime' && roll < 0.25) G.drops.push({ kind: 'gear', gearId: 'amulet', x: m.x, y: m.y + 16, t: 0 }); // P2-5: §5.2 amulet
  else if (m.type === 'beetle' && roll < 0.15) G.drops.push({ kind: 'gear', gearId: 'boots', x: m.x, y: m.y + 16, t: 0 });
  if (!m.elite && rng.chance(0.08)) G.drops.push({ kind: 'weapon', x: m.x + 14, y: m.y - 14, weaponId: rng.pick(['pick', 'crossbow', 'flask']), level: 1, t: 0 });
}

// Player attack with the selected weapon / flask item.
export function playerAttack(G) {
  const p = G.player;
  if (p.dead || p.atkCd > 0 || G.screen !== 'play') return;
  const w = activeWeapon(G);
  if (!w) return;
  p.atkCd = w.rate;
  const ang = p.facing;
  if (w.kind === 'melee') {
    p.swingT = 0.15; p.swingAng = ang;
    sfx('swing');
    const hit = (t) => {
      const d = dist(p.x, p.y, t.x, t.y);
      if (d < w.range + t.r && Math.abs(angDiff(Math.atan2(t.y - p.y, t.x - p.x), ang)) <= w.arc / 2) dealDamage(G, t, w.dmg, t.x, t.y);
    };
    for (const m of G.monsters) if (m.active && !m.dead && m.spawnT <= 0) hit(m);
    if (G.boss && !G.boss.dead && G.boss.active) hit(G.boss);
  } else if (w.kind === 'ranged') {
    sfx('shoot');
    G.projectiles.push({ x: p.x + Math.cos(ang) * 22, y: p.y + Math.sin(ang) * 22, vx: Math.cos(ang) * w.speed, vy: Math.sin(ang) * w.speed, r: 4, dmg: w.dmg, range: w.range, traveled: 0, color: '#C0C0C0' });
  } else if (w.kind === 'thrown') {
    sfx('throw');
    const land = throwLanding(G, p.x, p.y, ang, w.range);
    G.projectiles.push({ x: p.x, y: p.y, tx: land.x, ty: land.y, vx: 0, vy: 0, r: 7, dmg: w.dmg, edge: w.edge, radius: w.radius, thrown: true, color: '#7AC74F', speed: 420 });
    if (w.fromItem) { const it = p.items[p.itemSel]; it.count--; if (it.count <= 0) p.items[p.itemSel] = null; }
  }
}
// Step along the aim ray; the bottle stops at the first wall (P2-8).
export function throwLanding(G, x, y, ang, maxDist) {
  let lx = x, ly = y;
  for (let d = 20; d <= maxDist; d += 10) {
    const nx = x + Math.cos(ang) * d, ny = y + Math.sin(ang) * d;
    if (pointSolid(G.level, nx, ny)) break;
    lx = nx; ly = ny;
  }
  return { x: lx, y: ly };
}

export function explode(G, x, y, radius, dmg, edge) {
  sfx('explode');
  shake(G, 6, 0.25);
  spawnParticles(G, x, y, '#FF6B35', 15, 200, 0.5, 4);
  spawnParticles(G, x, y, '#8A8A8A', 4, 60, 0.8, 6);
  spawnRing(G, x, y, '#FF7A29', radius);
  const hurt = (t) => {
    const d = dist(x, y, t.x, t.y);
    if (d < radius + t.r && hasLineOfSight(G.level, x, y, t.x, t.y)) {
      const dd = d < radius * 0.5 ? dmg : (edge ?? Math.round(dmg / 2));
      dealDamage(G, t, dd, t.x, t.y);
    }
  };
  for (const m of G.monsters) if (m.active && !m.dead && m.spawnT <= 0) hurt(m);
  if (G.boss && !G.boss.dead && G.boss.active) hurt(G.boss);
}

export function updateProjectiles(G, dt) {
  const p = G.player;
  for (const pr of G.projectiles) {
    if (pr.thrown) {
      const d = dist(pr.x, pr.y, pr.tx, pr.ty), step = pr.speed * dt;
      if (d <= step + 4) { pr.done = true; explode(G, pr.tx, pr.ty, pr.radius, pr.dmg, pr.edge); }
      else { pr.x += (pr.tx - pr.x) / d * step; pr.y += (pr.ty - pr.y) / d * step; }
      continue;
    }
    pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.traveled += Math.hypot(pr.vx, pr.vy) * dt;
    if (pr.traveled > pr.range || pointSolid(G.level, pr.x, pr.y)) { pr.done = true; spawnParticles(G, pr.x, pr.y, '#C0C0C0', 3, 60, 0.2, 2); continue; }
    for (const m of G.monsters) {
      if (!m.active || m.dead || m.spawnT > 0 || m.dyingT > 0) continue;
      if (dist(pr.x, pr.y, m.x, m.y) < pr.r + m.r) { dealDamage(G, m, pr.dmg, m.x, m.y); pr.done = true; break; }
    }
    if (!pr.done && G.boss && !G.boss.dead && G.boss.active && dist(pr.x, pr.y, G.boss.x, G.boss.y) < pr.r + G.boss.r) {
      dealDamage(G, G.boss, pr.dmg, pr.x, pr.y); pr.done = true;
    }
  }
  G.projectiles = G.projectiles.filter(pr => !pr.done);
  // enemy projectiles
  for (const e of G.eprojectiles) {
    e.x += e.vx * dt; e.y += e.vy * dt; e.life -= dt;
    if (e.life <= 0 || pointSolid(G.level, e.x, e.y)) {
      if (e.from === 'boss' && e.life > 0) G.lavaPools.push({ x: e.x, y: e.y, r: 26, t: 3 });
      e.done = true; continue;
    }
    if (!p.dead && dist(e.x, e.y, p.x, p.y) < e.r + p.r) {
      e.done = true;
      if (e.from === 'boss') G.lavaPools.push({ x: e.x, y: e.y, r: 26, t: 3 });
      damagePlayer(G, e.dmg, e.x, e.y);
    }
  }
  G.eprojectiles = G.eprojectiles.filter(e => !e.done);
  // lava pools damage the player standing in them
  for (const pool of G.lavaPools) {
    pool.t -= dt;
    if (!p.dead && dist(p.x, p.y, pool.x, pool.y) < pool.r + p.r * 0.5) {
      pool.dps = (pool.dps || 0) + dt;
      if (pool.dps > 1) { pool.dps = 0; damagePlayer(G, 8, pool.x, pool.y, true); }
    }
  }
  G.lavaPools = G.lavaPools.filter(l => l.t > 0);
}
