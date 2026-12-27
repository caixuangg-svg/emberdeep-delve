// Minimap: 3 modes (small / large / off) on M. Rooms coloured by state,
// corridors as thin lines, "?" on unexplored rooms (REVIEW P2-14).
import { W, H, MONSTERS } from './config.js';

function roomColor(room, cur) {
  if (cur) return '#FFC53D';
  if (room.cleared) return '#4FD1C5';
  if (room.visited) return '#8A7B6B';
  return null;
}
export function drawMinimap(ctx, G) {
  if (G.mapMode === 2) return;
  const L = G.level;
  const big = G.mapMode === 1;
  const bx = big ? 320 : 1056, by = big ? 120 : 96;
  const bw = big ? 640 : 200, bh = big ? 480 : 150;
  if (big) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H); }
  ctx.fillStyle = 'rgba(11,11,18,0.8)';
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 8); ctx.fill();
  ctx.strokeStyle = '#55555F'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 8); ctx.stroke();
  const worldW = L.tw * 40, worldH = L.th * 40;
  const s = Math.min((bw - 24) / worldW, (bh - 24) / worldH);
  const ox = bx + (bw - worldW * s) / 2, oy = by + (bh - worldH * s) / 2;
  const rx = (x) => ox + x * s, ry = (y) => oy + y * s;
  // corridors: thin lines between connected rooms
  ctx.strokeStyle = '#55555F'; ctx.lineWidth = big ? 3 : 1.5;
  for (const id in L.adj) {
    const r = L.rooms[id];
    for (const nb of L.adj[id]) {
      if (nb < Number(id)) continue;
      const o = L.rooms[nb];
      ctx.beginPath(); ctx.moveTo(rx(r.x + r.w / 2), ry(r.y + r.h / 2)); ctx.lineTo(rx(o.x + o.w / 2), ry(o.y + o.h / 2)); ctx.stroke();
    }
  }
  for (const room of L.rooms) {
    const x = rx(room.x), y = ry(room.y), w = room.w * s, h = room.h * s;
    const cur = room.id === G.currentRoomId;
    const c = roomColor(room, cur);
    if (c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
    ctx.strokeStyle = cur ? '#FFFFFF' : '#55555F'; ctx.lineWidth = cur ? 2 : 1;
    ctx.strokeRect(x, y, w, h);
    if (!room.visited) {
      ctx.fillStyle = '#8A8A96'; ctx.font = (big ? 16 : 10) + 'px Arial'; ctx.textAlign = 'center';
      ctx.fillText('?', x + w / 2, y + h / 2 + 4);
    }
    if (room.kind === 'exit' && room.visited && G.floor < 3) {
      ctx.fillStyle = '#5BC85B'; ctx.font = (big ? 14 : 9) + 'px Arial'; ctx.textAlign = 'center';
      ctx.fillText('▼', x + w / 2, y + h / 2 + 4);
    }
    if (room.kind === 'boss') {
      ctx.fillStyle = '#E5484D'; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, big ? 8 : 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0B0B12';
      ctx.beginPath(); ctx.arc(x + w / 2 - 2, y + h / 2 - 1, 1, 0, Math.PI * 2); ctx.arc(x + w / 2 + 2, y + h / 2 - 1, 1, 0, Math.PI * 2); ctx.fill();
    }
    if (big) {
      ctx.fillStyle = '#D8D8E0'; ctx.font = '11px Arial'; ctx.textAlign = 'center';
      const label = room.kind === 'boss' ? 'Boss' : room.kind === 'treasure' ? '宝箱' : room.kind === 'exit' ? '出口' : room.kind === 'entrance' ? '入口' : (room.cleared ? '已清理' : room.monsters.filter(m => !m.dead).length + ' 只怪');
      ctx.fillText(label, x + w / 2, y + h + 12);
    }
  }
  // player dot with pulse
  const p = G.player, pulse = 3 + Math.sin(Date.now() / 200) * 1;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.arc(rx(p.x), ry(p.y), big ? pulse + 2 : pulse, 0, Math.PI * 2); ctx.fill();
  if (big) {
    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 18px Arial'; ctx.textAlign = 'center';
    ctx.fillText('第 ' + G.floor + ' 层 · 按 M 关闭', W / 2, by - 14);
  }
}
