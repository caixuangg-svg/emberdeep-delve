// Monsters: 5 kinds + mini slime + elite. AI per DESIGN.md §4.
import { MONSTERS, FLOORS, clamp, dist, angDiff, TILE } from './config.js';
import { moveCircle, circleHitsSolid, hasLineOfSight } from './map.js';
import { damagePlayer } from './player.js';
import { spawnParticles, spawnRing, addFloater } from './fx.js';
import { sfx } from './audio.js';

export function makeMonster(type, x, y, floorNum, elite, rng) {
  const def = MONSTERS[type], F = FLOORS[floorNum - 1];
  const hp = Math.round(def.hp * F.hpMul * (elite ? 3 : 1));
  return {
    type, name: (elite ? '精英' : '') + def.name, x, y, r: def.r * (elite ? 1.6 : 1),
    hp, maxHp: hp, dmg: Math.round(def.dmg * F.dmgMul * (elite ? 1.5 : 1)),
    speed: def.speed, atkCd: rng ? rng.range(0, 0.5) : 0, atkTimer: 0, elite: !!elite,
    flashT: 0, spawnT: 0.4, active: false, dead: false, dyingT: 0,
    hopT: rng ? rng.range(0, 1) : 0, hopPhase: 0, hopDir: 0,
    state: 'approach', stateT: 0, chargeAng: 0, charged: false, wingPh: rng ? rng.range(0, 6) : 0,
    kbMul: (def.kbMul || 1) * (elite ? 0.5 : 1),
  };
}

// Spawn a room's plan at deterministic interior points, clear of doors and the player.
export function spawnRoomMonsters(G, room) {
  const rng = G.rng, L = G.level;
  const doors = L.doors.filter(d => d.room === room.id);
  for (const plan of room.spawnPlan) {
    let x = 0, y = 0, ok = false, tries = 0;
    while (!ok && tries++ < 40) {
      x = room.x + TILE + 30 + rng.range(0, room.w - 2 * TILE - 60);
      y = room.y + TILE + 30 + rng.range(0, room.h - 2 * TILE - 60);
      ok = dist(x, y, G.player.x, G.player.y) > 120 && !doors.some(d => dist(x, y, d.cx, d.cy) < 90)
        && !room.monsters.some(m => dist(x, y, m.x, m.y) < 50);
    }
    const m = makeMonster(plan.type, x, y, G.floor, !!plan.elite, rng);
    m.roomId = room.id; m.spawnT = 0.4; m.active = false;
    room.monsters.push(m); G.monsters.push(m);
  }
}

function separate(G, m) {
  for (const o of G.monsters) {
    if (o === m || !o.active || o.dead) continue;
    const d = dist(m.x, m.y, o.x, o.y), min = m.r + o.r;
    if (d > 0.01 && d < min) {
      const push = (min - d) / 2, nx = (m.x - o.x) / d, ny = (m.y - o.y) / d;
      moveCircle(G.level, m, m.r, nx * push, ny * push);
    }
  }
}

export function updateMonsters(G, dt) {
  const p = G.player, L = G.level;
  for (const m of G.monsters) {
    if (m.dead) continue;
    if (!m.active) continue;
    if (m.spawnT > 0) { m.spawnT -= dt; continue; }
    if (m.dyingT > 0) { m.dyingT -= dt; if (m.dyingT <= 0) m.dead = true; continue; }
    if (m.flashT > 0) m.flashT -= dt;
    if (m.atkTimer > 0) m.atkTimer -= dt;
    const d = dist(m.x, m.y, p.x, p.y);
    const ang = Math.atan2(p.y - m.y, p.x - m.x);
    const chase = (sp) => moveCircle(L, m, m.r, Math.cos(ang) * sp * dt, Math.sin(ang) * sp * dt);
    switch (m.type) {
      case 'rat': case 'stone': case 'mini': {
        if (d < 320) chase(m.speed);
        break;
      }
      case 'bat': {
        m.wingPh += dt * 6;
        const want = 250;
        if (d < 220) moveCircle(L, m, m.r, -Math.cos(ang) * m.speed * dt, -Math.sin(ang) * m.speed * dt);
        else if (d > 280) chase(m.speed);
        else moveCircle(L, m, m.r, Math.cos(ang + Math.PI / 2) * m.speed * 0.5 * dt, Math.sin(ang + Math.PI / 2) * m.speed * 0.5 * dt);
        if (m.atkTimer <= 0 && d < 420 && hasLineOfSight(L, m.x, m.y, p.x, p.y)) {
          m.atkTimer = 2.2;
          G.eprojectiles.push({ x: m.x, y: m.y, vx: Math.cos(ang) * 200, vy: Math.sin(ang) * 200, r: 6, dmg: m.dmg, color: '#FF6B35', life: 3, from: 'bat' });
          sfx('shoot');
        }
        break;
      }
      case 'slime': {
        m.hopT -= dt;
        if (m.hopPhase === 0 && m.hopT <= 0) { m.hopPhase = 1; m.hopDir = ang; m.hopT = 0.45; }
        else if (m.hopPhase === 1) { moveCircle(L, m, m.r, Math.cos(m.hopDir) * 200 * dt, Math.sin(m.hopDir) * 200 * dt); if (m.hopT <= 0) { m.hopPhase = 2; m.hopT = 0.3; } }
        else if (m.hopPhase === 2 && m.hopT <= 0) { m.hopPhase = 0; m.hopT = 1.05; }
        break;
      }
      case 'beetle': {
        if (m.state === 'approach') {
          chase(m.speed);
          if (d < 260 && hasLineOfSight(L, m.x, m.y, p.x, p.y)) { m.state = 'windup'; m.stateT = 0.5; sfx('warn'); }
        } else if (m.state === 'windup') {
          m.stateT -= dt;
          if (m.stateT <= 0) { m.state = 'charge'; m.stateT = 0.7; m.chargeAng = Math.atan2(p.y - m.y, p.x - m.x); m.charged = false; }
        } else if (m.state === 'charge') {
          const ox = m.x, oy = m.y;
          moveCircle(L, m, m.r, Math.cos(m.chargeAng) * 380 * dt, Math.sin(m.chargeAng) * 380 * dt);
          m.stateT -= dt;
          if (Math.hypot(m.x - ox, m.y - oy) < 380 * dt * 0.5) { m.state = 'stunned'; m.stateT = 1.2; spawnParticles(G, m.x, m.y, '#FFC53D', 6, 80, 0.4, 3); }
          else if (m.stateT <= 0) m.state = 'approach';
        } else if (m.state === 'stunned') {
          m.stateT -= dt;
          if (m.stateT <= 0) m.state = 'approach';
        }
        break;
      }
    }
    separate(G, m);
    // contact damage
    if (!p.dead && d < m.r + p.r + 2 && m.atkTimer <= 0 && m.state !== 'stunned' && !(m.type === 'bat' && d > 40)) {
      if (m.type === 'beetle' && m.state === 'charge' && !m.charged) { m.charged = true; damagePlayer(G, m.dmg, m.x, m.y); m.atkTimer = 1.0; }
      else if (m.type !== 'beetle') { damagePlayer(G, m.dmg, m.x, m.y); m.atkTimer = MONSTERS[m.type].atkCd; }
    }
  }
}
