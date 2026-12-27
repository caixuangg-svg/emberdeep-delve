// Player: movement, sprint/stamina, damage, death. No DOM here.
import { PLAYER, clamp, dist } from './config.js';
import { moveCircle, pointSolid } from './map.js';
import { TILE } from './config.js';
import { spawnParticles, shake, addFloater } from './fx.js';
import { sfx } from './audio.js';

export function makePlayer(x, y) {
  return {
    x, y, r: PLAYER.r, hp: PLAYER.hp, maxHp: PLAYER.hp, stamina: PLAYER.stamina,
    facing: 0, moveAng: 0, moving: false, walkPh: 0,
    weapons: [{ id: 'pick', level: 1 }, { id: 'crossbow', level: 1 }],
    sel: 0, // 0 = weapon slot 1, 1 = weapon slot 2, 2 = item slot
    itemSel: 0, // which of the 3 item slots Q / attack uses when sel === 2
    items: [null, null, null], // {id, count}
    gear: { armor: 0, boots: 0, lamp: 0, amulet: 0 },
    atkCd: 0, hurtT: 0, swingT: 0, swingAng: 0, dead: false, deathT: 0,
    sprintLock: false, hasKey: false, lightMul: 1,
  };
}
export function speedOf(p) { return PLAYER.speed * (1 + 0.15 * p.gear.boots); }

export function updatePlayer(G, a, dt) {
  const p = G.player, L = G.level;
  if (p.dead) { p.deathT += dt; return; }
  let mx = (a.right ? 1 : 0) - (a.left ? 1 : 0), my = (a.down ? 1 : 0) - (a.up ? 1 : 0);
  const mag = Math.hypot(mx, my);
  if (mag > 0) { mx /= mag; my /= mag; p.moveAng = Math.atan2(my, mx); p.moving = true; p.walkPh += dt * 10; }
  else p.moving = false;
  // sprint with hysteresis (REVIEW P2-16): once empty, must recover to 20 before sprinting again
  if (p.stamina <= 0) p.sprintLock = true;
  if (p.stamina >= 20) p.sprintLock = false;
  const wantSprint = a.sprint && !p.sprintLock && p.stamina > 1 && p.moving;
  const sp = wantSprint ? PLAYER.sprint * (1 + 0.15 * p.gear.boots) : speedOf(p);
  if (wantSprint) p.stamina = Math.max(0, p.stamina - PLAYER.sprintCost * dt);
  else if (!p.moving) p.stamina = Math.min(PLAYER.stamina, p.stamina + PLAYER.staminaRegen * dt);
  else p.stamina = Math.min(PLAYER.stamina, p.stamina + 8 * dt);
  moveCircle(L, p, p.r, mx * sp * dt, my * sp * dt);
  p.facing = Math.atan2(a.my - (p.y - G.cam.y), a.mx - (p.x - G.cam.x));
  if (p.atkCd > 0) p.atkCd -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.swingT > 0) p.swingT -= dt;
  // spikes (floor 2+)
  for (const s of L.spikes) {
    if (s.state === 'idle' && Math.abs(p.x - s.x) < TILE / 2 + 6 && Math.abs(p.y - s.y) < TILE / 2 + 6) { s.state = 'warn'; s.t = 0.3; }
    else if (s.state === 'warn') { s.t -= dt; if (s.t <= 0) { s.state = 'cool'; s.t = 1.2; if (Math.abs(p.x - s.x) < TILE / 2 + 6 && Math.abs(p.y - s.y) < TILE / 2 + 6) damagePlayer(G, 10, s.x, s.y, true); } }
    else if (s.state === 'cool') { s.t -= dt; if (s.t <= 0) s.state = 'idle'; }
  }
  // fountain healing
  const f = L.fountain;
  if (f && dist(p.x, p.y, f.x, f.y) < f.r && p.hp < p.maxHp) {
    p.hp = Math.min(p.maxHp, p.hp + 5 * dt);
    if (G.rng.next() < dt * 6) spawnParticles(G, p.x, p.y - 10, '#5BC85B', 1, 30, 0.5, 2);
  }
}

export function damagePlayer(G, raw, sx, sy, ignoreArmor = false) {
  const p = G.player;
  if (p.dead || G.screen !== 'play') return;
  const dmg = Math.max(1, raw - (ignoreArmor ? 0 : p.gear.armor * 5));
  p.hp -= dmg;
  p.hurtT = 0.1;
  G.hurtFlash = 0.2;
  shake(G, 4, 0.15);
  sfx('hurt');
  spawnParticles(G, p.x, p.y, '#E5484D', 5, 100, 0.3, 3);
  // knockback 8px away from the source, with collision (REVIEW P2-9)
  if (sx !== undefined) {
    const d = Math.max(1, dist(p.x, p.y, sx, sy));
    moveCircle(G.level, p, p.r, (p.x - sx) / d * 8, (p.y - sy) / d * 8);
  }
  if (p.hp <= 0) {
    p.hp = 0; p.dead = true; p.deathT = 0;
    sfx('death');
    // drop exactly half the gold, remainder spread over the first piles (REVIEW P2-17)
    const lost = Math.floor(G.gold / 2), piles = 8, base = Math.floor(lost / piles), rem = lost % piles;
    G.gold -= lost;
    for (let i = 0; i < piles; i++) {
      const v = base + (i < rem ? 1 : 0);
      if (v > 0) G.drops.push({ kind: 'gold', x: p.x + G.rng.range(-45, 45), y: p.y + G.rng.range(-45, 45), value: v, t: 0 });
    }
    addFloater(G, p.x, p.y - 24, '-' + lost + ' 金币', '#FFC53D', 14);
  }
}

export function healPlayer(G, amount) {
  const p = G.player;
  const healed = Math.min(amount, p.maxHp - p.hp);
  p.hp += healed;
  if (healed > 0) addFloater(G, p.x, p.y - 26, '+' + healed + ' 血', '#5BC85B', 14);
  return healed;
}
export function playerLightRadius(G) {
  return G.level.light * (1 + 0.2 * G.player.gear.lamp) * G.player.lightMul;
}
