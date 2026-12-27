// Dungeon generation: rooms on a cell grid, corridors, doors, furniture, decor, spawns.
// P0 fix (REVIEW P0-1): every door is born OPEN; a combat room's doors only shut when the
// player walks into it uncleared. Doors of entrance / treasure / exit rooms never shut.
import { TILE, FLOORS } from './config.js';
import { createRandom } from './random.js';

const PITCH = [{ w: 19, h: 15 }, { w: 19, h: 15 }, { w: 27, h: 21 }]; // tiles per cell
const ROOM_T = { w: 16, h: 12 }; // normal room tiles
const BOSS_T = { w: 24, h: 18 }; // boss room tiles
const GRID = [{ w: 3, h: 2 }, { w: 3, h: 3 }, { w: 3, h: 3 }];

export function tileIndex(L, tx, ty) { return ty * L.tw + tx; }
export function tileAt(L, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= L.tw || ty >= L.th) return 1;
  return L.tiles[tileIndex(L, tx, ty)];
}
export function doorCovering(L, tx, ty) {
  for (const d of L.doors) if (!d.open && tx >= d.x0 && tx <= d.x1 && ty >= d.y0 && ty <= d.y1) return d;
  return null;
}
export function tileSolid(L, tx, ty) { return tileAt(L, tx, ty) === 1 || doorCovering(L, tx, ty) !== null; }
export function pointSolid(L, x, y) { return tileSolid(L, Math.floor(x / TILE), Math.floor(y / TILE)); }

export function circleHitsSolid(L, x, y, r) {
  const x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r) / TILE);
  const y0 = Math.floor((y - r) / TILE), y1 = Math.floor((y + r) / TILE);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!tileSolid(L, tx, ty)) continue;
    const cx = Math.max(tx * TILE, Math.min(x, tx * TILE + TILE));
    const cy = Math.max(ty * TILE, Math.min(y, ty * TILE + TILE));
    const dx = x - cx, dy = y - cy;
    if (dx * dx + dy * dy < r * r) return true;
  }
  return false;
}
// Axis-separated circle move with tile collision. Moves as far as possible along each
// axis (binary search) instead of reverting the whole step: an entity that touches a
// wall stops AT the wall and can always move away again (a full revert wedges an
// entity that overlaps a wall tile, e.g. when a door shuts on it).
function moveAxis(L, e, r, dx, dy) {
  if (dx === 0 && dy === 0) return;
  const ox = e.x, oy = e.y;
  e.x += dx; e.y += dy;
  if (!circleHitsSolid(L, e.x, e.y, r)) return;
  let lo = 0, hi = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    e.x = ox + dx * mid; e.y = oy + dy * mid;
    if (circleHitsSolid(L, e.x, e.y, r)) hi = mid; else lo = mid;
  }
  e.x = ox + dx * lo; e.y = oy + dy * lo;
}
export function moveCircle(L, e, r, dx, dy) {
  moveAxis(L, e, r, dx, 0);
  moveAxis(L, e, r, 0, dy);
}
export function hasLineOfSight(L, x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0), steps = Math.max(1, Math.ceil(d / 10));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (pointSolid(L, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
  }
  return true;
}
export function roomAt(L, x, y) {
  for (const r of L.rooms) if (x > r.x + TILE && x < r.x + r.w - TILE && y > r.y + TILE && y < r.y + r.h - TILE) return r;
  return null;
}
export function roomPath(L, fromId, toId) {
  if (fromId === toId) return [fromId];
  const prev = new Map([[fromId, -1]]), q = [fromId];
  while (q.length) {
    const cur = q.shift();
    for (const nb of L.adj[cur] || []) if (!prev.has(nb)) { prev.set(nb, cur); if (nb === toId) { const path = [toId]; let n = toId; while (prev.get(n) !== -1) { n = prev.get(n); path.unshift(n); } return path; } q.push(nb); }
  }
  return [fromId];
}

function carve(L, tx0, ty0, tx1, ty1) {
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (tx >= 0 && ty >= 0 && tx < L.tw && ty < L.th) L.tiles[tileIndex(L, tx, ty)] = 0;
}

export function generateFloor(floorNum, seed) {
  const rng = createRandom(seed * 7919 + floorNum * 104729 + 13);
  const F = FLOORS[floorNum - 1], grid = GRID[floorNum - 1], pitch = PITCH[floorNum - 1];
  const tw = grid.w * pitch.w, th = grid.h * pitch.h;
  const L = { floor: floorNum, seed, tw, th, tiles: new Uint8Array(tw * th).fill(1), rooms: [], doors: [], adj: {}, torches: [], spikes: [], decor: [], chest: null, shop: null, fountain: null, stairs: null, portal: null, exitRoomId: -1, bossRoomId: -1, entranceId: -1, light: F.light };
  // --- place cells: spanning tree over the grid ---
  const cells = [], key = (x, y) => y * grid.w + x;
  const startX = rng.int(0, grid.w - 1), startY = rng.int(0, grid.h - 1);
  const placed = new Set([key(startX, startY)]), order = [[startX, startY]];
  const edges = new Set();
  const edgeKey = (a, b) => a < b ? a + ':' + b : b + ':' + a;
  while (order.length < F.rooms) {
    const [cx, cy] = rng.pick(order);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => cx + dx >= 0 && cx + dx < grid.w && cy + dy >= 0 && cy + dy < grid.h && !placed.has(key(cx + dx, cy + dy)));
    if (!dirs.length) continue;
    const [dx, dy] = rng.pick(dirs);
    placed.add(key(cx + dx, cy + dy)); order.push([cx + dx, cy + dy]);
    edges.add(edgeKey(key(cx, cy), key(cx + dx, cy + dy)));
  }
  // a few extra loops so the map is not a pure tree
  for (const [cx, cy] of order) for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const nx = cx + dx, ny = cy + dy;
    if (nx < grid.w && ny < grid.h && placed.has(key(nx, ny)) && !edges.has(edgeKey(key(cx, cy), key(nx, ny))) && rng.chance(0.3)) edges.add(edgeKey(key(cx, cy), key(nx, ny)));
  }
  // --- rooms ---
  const roomOfCell = new Map();
  const distFromStart = new Map([[key(startX, startY), 0]]);
  { const q = [[startX, startY]]; while (q.length) { const [cx, cy] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nk = key(cx + dx, cy + dy); if (placed.has(nk) && !distFromStart.has(nk)) { distFromStart.set(nk, distFromStart.get(cx * 0 + key(cx, cy)) + 1); q.push([cx + dx, cy + dy]); } } } }
  let exitCell = order[0], bestD = -1;
  for (const [cx, cy] of order) { const d = distFromStart.get(key(cx, cy)) || 0; if (d > bestD) { bestD = d; exitCell = [cx, cy]; } }
  const treasureCandidates = order.filter(([cx, cy]) => !(cx === startX && cy === startY) && !(cx === exitCell[0] && cy === exitCell[1]));
  const treasureCell = rng.pick(treasureCandidates);
  order.forEach(([cx, cy], i) => {
    const isExit = cx === exitCell[0] && cy === exitCell[1];
    const isBoss = floorNum === 3 && isExit;
    const rt = isBoss ? BOSS_T : ROOM_T;
    const ox = Math.floor((pitch.w - rt.w) / 2), oy = Math.floor((pitch.h - rt.h) / 2);
    const tx = cx * pitch.w + ox, ty = cy * pitch.h + oy;
    const kind = (cx === startX && cy === startY) ? 'entrance' : isBoss ? 'boss' : isExit ? 'exit' : (cx === treasureCell[0] && cy === treasureCell[1]) ? 'treasure' : 'combat';
    const room = { id: i, kind, cellX: cx, cellY: cy, tx, ty, tw: rt.w, th: rt.h, x: tx * TILE, y: ty * TILE, w: rt.w * TILE, h: rt.h * TILE, cleared: kind !== 'combat' && kind !== 'boss', visited: false, spawned: false, monsters: [], decor: [], torches: [], spikes: [], spawnPlan: [] };
    carve(L, tx + 1, ty + 1, tx + rt.w - 2, ty + rt.h - 2);
    L.rooms.push(room); roomOfCell.set(key(cx, cy), room);
    if (kind === 'entrance') L.entranceId = i;
    if (isExit) L.exitRoomId = i;
    if (isBoss) L.bossRoomId = i;
  });
  // --- corridors + doors ---
  const cRow = (cy) => cy * pitch.h + Math.floor(pitch.h / 2);
  const cCol = (cx) => cx * pitch.w + Math.floor(pitch.w / 2);
  for (const e of edges) {
    const [a, b] = e.split(':').map(Number);
    const ra = L.rooms.find(r => key(r.cellX, r.cellY) === a), rb = L.rooms.find(r => key(r.cellX, r.cellY) === b);
    if (!ra || !rb) continue;
    L.adj[ra.id] = L.adj[ra.id] || []; L.adj[rb.id] = L.adj[rb.id] || [];
    L.adj[ra.id].push(rb.id); L.adj[rb.id].push(ra.id);
    const addDoor = (room, x0, y0, x1, y1) => { const d = { room: room.id, x0, y0, x1, y1, open: true, cx: ((x0 + x1 + 1) / 2) * TILE, cy: ((y0 + y1 + 1) / 2) * TILE }; L.doors.push(d); return d; };
    if (ra.cellY === rb.cellY) { // horizontal corridor
      const row = cRow(ra.cellY), left = ra.cellX < rb.cellX ? ra : rb, right = ra.cellX < rb.cellX ? rb : ra;
      carve(L, left.tx + left.tw - 1, row - 1, right.tx, row + 1);
      addDoor(left, left.tx + left.tw - 1, row - 1, left.tx + left.tw - 1, row + 1);
      addDoor(right, right.tx, row - 1, right.tx, row + 1);
    } else { // vertical corridor
      const col = cCol(ra.cellX), top = ra.cellY < rb.cellY ? ra : rb, bot = ra.cellY < rb.cellY ? rb : ra;
      carve(L, col - 1, top.ty + top.th - 1, col + 1, bot.ty);
      addDoor(top, col - 1, top.ty + top.th - 1, col + 1, top.ty + top.th - 1);
      addDoor(bot, col - 1, bot.ty, col + 1, bot.ty);
    }
  }
  // --- furniture ---
  const exitRoom = L.rooms[L.exitRoomId], entRoom = L.rooms[L.entranceId];
  const roomCenter = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  if (floorNum === 3) { const c = roomCenter(exitRoom); L.portal = { x: c.x, y: c.y, active: false }; }
  else { const c = roomCenter(exitRoom); L.stairs = { x: c.x, y: c.y }; }
  const trRoom = L.rooms.find(r => r.kind === 'treasure');
  if (trRoom) { const c = roomCenter(trRoom); L.chest = { x: c.x, y: c.y - 20, opened: false, locked: floorNum === 2 }; }
  // shop + fountain: exit room on floors 1-2; entrance room on floor 3 (boss-room safe-house patch, REVIEW P2-20 / DESIGN 13.1)
  const sfRoom = floorNum === 3 ? entRoom : exitRoom;
  L.shop = { x: sfRoom.x + 90, y: sfRoom.y + 90 };
  L.fountain = { x: sfRoom.x + sfRoom.w - 90, y: sfRoom.y + 90, r: 46 };
  // --- torches, decor, spikes, spawn plans ---
  const firstCombat = L.rooms.filter(r => r.kind === 'combat').sort((a, b) => (distFromStart.get(key(a.cellX, a.cellY)) || 0) - (distFromStart.get(key(b.cellX, b.cellY)) || 0))[0];
  for (const room of L.rooms) {
    const rr = createRandom(seed * 31 + room.id * 977 + floorNum);
    const nTorch = room.kind === 'boss' ? 4 : room.kind === 'entrance' ? 3 : 2 + rr.int(0, 1);
    for (let i = 0; i < nTorch; i++) {
      const side = rr.pick(['top', 'bottom', 'left', 'right']);
      let x, y;
      if (side === 'top') { x = room.x + rr.range(80, room.w - 80); y = room.y + TILE + 8; }
      else if (side === 'bottom') { x = room.x + rr.range(80, room.w - 80); y = room.y + room.h - TILE - 8; }
      else if (side === 'left') { x = room.x + TILE + 8; y = room.y + rr.range(80, room.h - 80); }
      else { x = room.x + room.w - TILE - 8; y = room.y + rr.range(80, room.h - 80); }
      const t = { x, y, ph: rr.range(0, 6) };
      room.torches.push(t); L.torches.push(t);
    }
    // decor: 3-5 pieces, >=1 wall + >=1 corner, kept 40px clear of doors/stairs/chest/shop/fountain
    const blocked = [];
    for (const d of L.doors.filter(d => d.room === room.id)) blocked.push({ x: d.cx, y: d.cy, r: 70 });
    if (L.stairs && room.kind === 'exit') blocked.push({ x: L.stairs.x, y: L.stairs.y, r: 80 });
    if (L.chest && room.kind === 'treasure') blocked.push({ x: L.chest.x, y: L.chest.y, r: 80 });
    if (L.shop && sfRoom === room) { blocked.push({ x: L.shop.x, y: L.shop.y, r: 80 }); blocked.push({ x: L.fountain.x, y: L.fountain.y, r: 90 }); }
    const types = floorNum === 1 ? ['cart', 'rail', 'beam', 'ore', 'barrel', 'pick'] : floorNum === 2 ? ['crystal', 'stalactite', 'pillar', 'rubble'] : ['lavaCrack', 'emberVent', 'bone', 'brazier'];
    const nDec = 3 + rr.int(0, 2) + (room.kind === 'treasure' || room.kind === 'boss' ? 1 : 0);
    let tries = 0;
    while (room.decor.length < nDec && tries++ < 40) {
      const edge = rr.chance(0.5);
      const x = edge ? rr.pick([room.x + 70, room.x + room.w - 70]) : room.x + rr.range(70, room.w - 70);
      const y = edge ? room.y + rr.range(70, room.h - 70) : rr.pick([room.y + 70, room.y + room.h - 70]);
      if (blocked.some(b => Math.hypot(x - b.x, y - b.y) < b.r)) continue;
      if (room.decor.some(d => Math.hypot(x - d.x, y - d.y) < 60)) continue;
      const d = { type: rr.pick(types), x, y, s: rr.range(0.8, 1.3), ph: rr.range(0, 6) };
      room.decor.push(d); L.decor.push(d);
    }
    if (room.kind === 'treasure' && floorNum === 3) { const d = { type: 'rug', x: room.x + room.w / 2, y: room.y + room.h / 2 + 60, s: 1, ph: 0 }; room.decor.push(d); L.decor.push(d); }
    // spikes (floor 2+ combat rooms)
    if (floorNum >= 2 && room.kind === 'combat') {
      const nSp = rr.int(2, 4);
      for (let i = 0; i < nSp; i++) {
        const tx = room.tx + 2 + rr.int(0, room.tw - 5), ty = room.ty + 2 + rr.int(0, room.th - 5);
        const s = { tx, ty, x: tx * TILE + 20, y: ty * TILE + 20, state: 'idle', t: 0 };
        room.spikes.push(s); L.spikes.push(s);
      }
    }
    // spawn plan
    if (room.kind === 'combat') {
      const plan = [];
      if (floorNum === 1) {
        if (room === firstCombat) { for (let i = 0; i < 3; i++) plan.push({ type: 'rat' }); }
        else { const n = rr.int(3, 5); for (let i = 0; i < n; i++) plan.push({ type: 'rat' }); if (rr.chance(0.7)) plan.push({ type: 'stone' }); }
      } else if (floorNum === 2) {
        const n = rr.int(4, 6);
        const pool = ['rat', 'rat', 'stone', 'bat', 'slime', 'beetle'];
        for (let i = 0; i < n; i++) plan.push({ type: rr.pick(pool) });
        if (!plan.some(p => p.type === 'bat' || p.type === 'slime')) plan[0].type = rr.pick(['bat', 'slime']);
        if (!plan.some(p => p.type === 'stone')) plan.push({ type: 'stone' });
      } else {
        const n = rr.int(5, 7);
        const pool = ['stone', 'stone', 'beetle', 'beetle', 'bat', 'bat', 'rat', 'slime'];
        for (let i = 0; i < n; i++) plan.push({ type: rr.pick(pool) });
      }
      room.spawnPlan = plan;
    }
  }
  // elite: one per floor, a random combat room monster (not the first combat room on floor 1)
  const eliteRooms = L.rooms.filter(r => r.kind === 'combat' && r.spawnPlan.length > 1 && r !== firstCombat);
  if (eliteRooms.length) { const er = rng.pick(eliteRooms); er.spawnPlan[rng.int(0, er.spawnPlan.length - 1)].elite = true; }
  return L;
}
