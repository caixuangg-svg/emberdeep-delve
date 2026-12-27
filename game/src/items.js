// Drops, pickups, chest, shop, gear. Fixes: P2-1 shop Lv3 refund; P2-2 big potion gets a
// source (chest) and works with both pickup paths; P2-15 drops outrank shop/chest for E.
import { WEAPONS, GEAR, ITEMS, SHOP, dist } from './config.js';
import { spawnParticles, addFloater } from './fx.js';
import { sfx } from './audio.js';
import { throwLanding, explode } from './weapons.js';
import { healPlayer } from './player.js';

function freeItemSlot(p) { for (let i = 0; i < 3; i++) if (!p.items[i]) return i; return -1; }
function addItem(p, id, count = 1, level = 1) {
  for (let i = 0; i < 3; i++) if (p.items[i] && p.items[i].id === id) { p.items[i].count += count; return true; }
  const s = freeItemSlot(p);
  if (s < 0) return false;
  p.items[s] = { id, count, level };
  return true;
}
function msg(G, text, color = '#FFFFFF') { G.msg = { text, t: 1.6, color }; }

export function updateDrops(G, dt) {
  const p = G.player;
  for (const d of G.drops) {
    d.t += dt;
    if (p.dead) continue;
    const dd = dist(p.x, p.y, d.x, d.y);
    if (d.kind === 'gold' && dd < 30) {
      d.got = true; G.gold += d.value; G.score += d.value; G.stats.gold += d.value;
      addFloater(G, p.x, p.y - 24, '+' + d.value + ' 金币', '#FFC53D', 13);
      spawnParticles(G, d.x, d.y, '#FFC53D', 4, 80, 0.3, 2);
      sfx('coin');
    } else if ((d.kind === 'potion' || d.kind === 'bigPotion') && dd < 30) {
      if (addItem(p, d.kind, 1)) { d.got = true; sfx('potion'); addFloater(G, p.x, p.y - 24, '+' + (d.kind === 'bigPotion' ? '大血瓶' : '小血瓶'), '#5BC85B', 13); }
    }
  }
  G.drops = G.drops.filter(d => !d.got);
}

// A drop the player can actually take right now. A max-level weapon (or a second
// key) is not pickable — E must skip it and reach the next drop, or the player
// gets stuck pressing E on a drop that never leaves the ground.
export function canPickupDrop(G, d) {
  const p = G.player;
  if (d.kind === 'weapon') {
    if (d.weaponId === 'flask') {
      const cur = p.items[0];
      return !cur || (cur.id === 'flask' && cur.level < 3);
    }
    const slot = d.weaponId === 'pick' ? 0 : 1;
    const cur = p.weapons[slot];
    return cur.id !== d.weaponId || cur.level < 3;
  }
  if (d.kind === 'key') return !p.hasKey;
  return true; // gear stacks, heart always pickable
}

// What E would do right now. Drops outrank facilities (P2-15).
export function nearestInteractable(G) {
  const p = G.player, L = G.level;
  let best = null, bd = 52;
  for (const d of G.drops) {
    if (d.kind === 'gold' || d.kind === 'potion' || d.kind === 'bigPotion') continue;
    if (!canPickupDrop(G, d)) continue;
    const dd = dist(p.x, p.y, d.x, d.y);
    if (dd < bd) { bd = dd; best = { type: 'drop', drop: d, label: dropLabel(d) }; }
  }
  if (best) return best;
  if (L.stairs && dist(p.x, p.y, L.stairs.x, L.stairs.y) < 64) return { type: 'stairs', label: '下楼' };
  if (L.portal && L.portal.active && dist(p.x, p.y, L.portal.x, L.portal.y) < 64) return { type: 'portal', label: '走出烬渊' };
  if (L.chest && !L.chest.opened && dist(p.x, p.y, L.chest.x, L.chest.y) < 72) return { type: 'chest', label: L.chest.locked && !p.hasKey ? '宝箱（上锁，需钥匙）' : '开宝箱' };
  if (L.shop && dist(p.x, p.y, L.shop.x, L.shop.y) < 72) return { type: 'shop', label: '补给机' };
  return null;
}
function dropLabel(d) {
  if (d.kind === 'weapon') return '拾取 ' + WEAPONS[d.weaponId].name + ' Lv' + d.level;
  if (d.kind === 'gear') return '拾取 ' + GEAR[d.gearId].name;
  if (d.kind === 'key') return '拾取 宝箱钥匙';
  if (d.kind === 'heart') return '拾取 余烬之心';
  return '拾取';
}

export function doInteract(G) {
  const it = nearestInteractable(G);
  if (!it) return null;
  const p = G.player;
  if (it.type === 'stairs') return { type: 'descend' };
  if (it.type === 'portal') return { type: 'victory' };
  if (it.type === 'shop') return { type: 'shop' };
  if (it.type === 'chest') {
    const c = G.level.chest;
    if (c.locked && !p.hasKey) { msg(G, '宝箱上锁了，需要钥匙（击败本层精英怪）', '#E5484D'); sfx('hurt'); return { type: 'none' }; }
    c.opened = true; sfx('chest');
    const wid = G.rng.pick(['pick', 'crossbow', 'flask']);
    G.drops.push({ kind: 'weapon', x: c.x - 30, y: c.y + 30, weaponId: wid, level: 1, t: 0 });
    G.drops.push({ kind: 'gold', x: c.x + 30, y: c.y + 30, value: G.rng.int(10, 20), t: 0 });
    if (G.rng.chance(0.3)) G.drops.push({ kind: 'bigPotion', x: c.x, y: c.y + 44, t: 0 }); // P2-2 source
    msg(G, '宝箱打开了！', '#FFC53D');
    return { type: 'chest' };
  }
  const d = it.drop;
  if (d.kind === 'weapon') {
    const def = WEAPONS[d.weaponId];
    if (d.weaponId === 'flask') {
      const cur = p.items[0];
      if (cur && cur.id === 'flask') {
        if (cur.level >= 3) { msg(G, '火油瓶已是最高等级', '#FFC53D'); return { type: 'none' }; }
        cur.level++; d.got = true; sfx('weapon'); msg(G, '火油瓶升级！Lv' + cur.level, '#FFC53D'); spawnParticles(G, p.x, p.y, '#FFC53D', 10, 120, 0.5, 3);
      } else if (!cur) { p.items[0] = { id: 'flask', count: 3, level: d.level }; d.got = true; sfx('weapon'); }
      else { msg(G, '道具槽满了，先用掉里面的东西', '#E5484D'); return { type: 'none' }; }
      G.drops = G.drops.filter(x => !x.got);
      return { type: 'picked' };
    }
    const slot = d.weaponId === 'pick' ? 0 : 1;
    const cur = p.weapons[slot];
    if (cur.id === d.weaponId) {
      if (cur.level >= 3) { msg(G, def.name + '已是最高等级', '#FFC53D'); return { type: 'none' }; }
      cur.level++; d.got = true; sfx('weapon'); msg(G, def.name + '升级！Lv' + cur.level, '#FFC53D');
      spawnParticles(G, p.x, p.y, '#FFC53D', 10, 120, 0.5, 3);
    } else {
      p.weapons[slot] = { id: d.weaponId, level: d.level };
      d.weaponId = cur.id; d.level = cur.level; d.x = p.x + 20; d.y = p.y; d.t = 0; // old weapon drops on the ground
      sfx('weapon');
    }
    G.drops = G.drops.filter(x => !x.got);
    return { type: 'picked' };
  }
  if (d.kind === 'gear') {
    applyGear(G, d.gearId); d.got = true; sfx('pickup');
    G.drops = G.drops.filter(x => !x.got);
    return { type: 'picked' };
  }
  if (d.kind === 'key') { p.hasKey = true; d.got = true; sfx('pickup'); msg(G, '拿到宝箱钥匙！', '#FFC53D'); G.drops = G.drops.filter(x => !x.got); return { type: 'picked' }; }
  if (d.kind === 'heart') {
    d.got = true; sfx('victory');
    if (G.level.portal) G.level.portal.active = true;
    msg(G, '余烬之心到手了！走出出口！', '#FFC53D');
    G.drops = G.drops.filter(x => !x.got);
    return { type: 'picked' };
  }
  return null;
}

export function applyGear(G, id) {
  const p = G.player;
  if (id === 'armor') { p.gear.armor++; msg(G, '铁甲碎片：防御 +5', '#9AA0A6'); }
  else if (id === 'boots') { p.gear.boots++; msg(G, '冲锋靴：移速 +15%', '#8A5A2B'); }
  else if (id === 'lamp') { p.gear.lamp++; msg(G, '提灯油：光照 +20%', '#FFC53D'); }
  else if (id === 'amulet') { p.gear.amulet++; p.maxHp += 20; p.hp += 20; msg(G, '晶簇护符：生命上限 +20', '#4FD1C5'); }
  addFloater(G, p.x, p.y - 26, GEAR[id].name, GEAR[id].color, 14);
}

// Q / right-click: use the selected item slot.
export function useSelectedItem(G) {
  const p = G.player;
  const it = p.items[p.itemSel];
  if (!it) { msg(G, '道具槽是空的', '#8A7B6B'); return; }
  if (it.id === 'potion' || it.id === 'bigPotion') {
    const healed = healPlayer(G, ITEMS[it.id].heal);
    if (healed <= 0) { msg(G, '血量已满', '#8A7B6B'); return; }
    it.count--; sfx('heal');
    spawnParticles(G, p.x, p.y, '#5BC85B', 8, 80, 0.5, 3);
  } else if (it.id === 'bomb') {
    const land = throwLanding(G, p.x, p.y, p.facing, 200);
    G.projectiles.push({ x: p.x, y: p.y, tx: land.x, ty: land.y, vx: 0, vy: 0, r: 7, dmg: ITEMS.bomb.dmg, radius: ITEMS.bomb.radius, thrown: true, color: '#2B2B2B', speed: 420 });
    it.count--; sfx('throw');
  } else if (it.id === 'flask') {
    p.sel = 2; // throw via attack
    return;
  }
  if (it.count <= 0) p.items[p.itemSel] = null;
}

export function buyShopItem(G, idx) {
  const p = G.player;
  const offers = [
    { id: 'potion', name: '小血瓶', price: SHOP.potion },
    { id: 'bomb', name: '炸弹', price: SHOP.bomb },
    { id: 'weapon', name: '随机武器', price: SHOP.weapon },
  ];
  const o = offers[idx];
  if (!o || G.gold < o.price) { msg(G, '金币不够', '#E5484D'); return; }
  if (o.id === 'weapon') {
    const wid = G.rng.pick(['pick', 'crossbow', 'flask']);
    if (wid === 'flask') {
      const cur = p.items[0];
      if (cur && cur.id === 'flask' && cur.level >= 3) { msg(G, '火油瓶已是最高等级，已退款', '#FFC53D'); return; } // P2-1
      if (cur && cur.id === 'flask') { cur.level++; }
      else if (!cur) p.items[0] = { id: 'flask', count: 3, level: 1 };
      else { msg(G, '道具槽满了，已退款', '#E5484D'); return; }
    } else {
      const slot = wid === 'pick' ? 0 : 1, cur = p.weapons[slot];
      if (cur.id === wid && cur.level >= 3) { msg(G, WEAPONS[wid].name + '已是最高等级，已退款', '#FFC53D'); return; } // P2-1
      if (cur.id === wid) cur.level++;
      else p.weapons[slot] = { id: wid, level: 1 };
    }
    G.gold -= o.price; sfx('weapon'); msg(G, '买到了 ' + WEAPONS[wid].name + '！', '#FFC53D');
    return;
  }
  if (!addItem(p, o.id, 1)) { msg(G, '背包满了！已退款', '#E5484D'); return; }
  G.gold -= o.price; sfx('coin'); msg(G, '买到了 ' + o.name, '#5BC85B');
}
