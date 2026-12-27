// Rendering: dungeon, decor, monsters, Boss v2, player, lighting, screens.
// All art is Canvas geometry; no external images. Flash uses a white overlay,
// never ctx.filter (REVIEW P2-25).
import { W, H, TILE, FLOORS, WEAPONS, MONSTERS, GEAR, ITEMS, dist } from './config.js';
import { drawHUD, drawItemIcon } from './hud.js';
import { drawMinimap } from './minimap.js';
import { weaponStats } from './weapons.js';
import { playerLightRadius } from './player.js';

let buttons = [];
export function getButtons() { return buttons; }
let lightCanvas = null, staticCanvas = null, staticLevel = null;

function btn(ctx, id, x, y, w, h, label, accent) {
  buttons.push({ id, x, y, w, h });
  ctx.fillStyle = accent ? '#FFC53D' : 'rgba(255,255,255,0.08)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = accent ? '#FFB703' : '#55555F'; ctx.lineWidth = accent ? 2 : 1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.stroke();
  ctx.fillStyle = accent ? '#0B0B12' : '#FFFFFF'; ctx.font = 'bold 18px Arial'; ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 6);
}
function panelBig(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(11,11,18,0.88)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = '#55555F'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.stroke();
}
function hash2(tx, ty) { let h = (tx * 73 + ty * 149) ^ 0x9e3779b9; h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }

function drawTiles(ctx, G) {
  const L = G.level, cam = G.cam;
  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1), x1 = Math.min(L.tw - 1, Math.ceil((cam.x + W) / TILE) + 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1), y1 = Math.min(L.th - 1, Math.ceil((cam.y + H) / TILE) + 1);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const px = tx * TILE, py = ty * TILE, v = L.tiles[ty * L.tw + tx];
    if (v === 1) {
      ctx.fillStyle = '#4A4238'; ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#6B5D4F'; ctx.fillRect(px, py, TILE, 4);
      ctx.fillStyle = '#1E1A16'; ctx.fillRect(px, py + TILE - 6, TILE, 6);
      if (hash2(tx, ty) < 0.3) { ctx.strokeStyle = '#1E1A16'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px + 8, py + 10); ctx.lineTo(px + 20, py + 26); ctx.lineTo(px + 14, py + 36); ctx.stroke(); }
      if (hash2(tx + 9, ty + 4) < 0.2) { ctx.fillStyle = '#3A5F3A'; ctx.beginPath(); ctx.arc(px + 20, py + 20, 7, 0, Math.PI * 2); ctx.fill(); }
    } else {
      const r = hash2(tx, ty);
      ctx.fillStyle = r < 0.15 ? '#3A342E' : r < 0.3 ? '#26221E' : '#2E2A26';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = '#241F1C'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
      if (hash2(tx + 3, ty + 7) < 0.08) { ctx.fillStyle = 'rgba(30,26,22,0.4)'; ctx.beginPath(); ctx.ellipse(px + 20, py + 22, 12, 6, 0, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  // closed doors: iron bars
  for (const d of L.doors) {
    if (d.open) continue;
    const x = d.x0 * TILE, y = d.y0 * TILE, w = (d.x1 - d.x0 + 1) * TILE, h = (d.y1 - d.y0 + 1) * TILE;
    ctx.fillStyle = '#3A3A44'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#22222A'; ctx.lineWidth = 2;
    const vert = w < h;
    for (let i = 0; i <= (vert ? w : h); i += 12) {
      ctx.beginPath();
      if (vert) { ctx.moveTo(x + i, y); ctx.lineTo(x + i, y + h); } else { ctx.moveTo(x, y + i); ctx.lineTo(x + w, y + i); }
      ctx.stroke();
    }
  }
}

function drawDecor(ctx, G) {
  const L = G.level, cam = G.cam, t = performance.now() / 1000;
  for (const d of L.decor) {
    if (d.x < cam.x - 80 || d.x > cam.x + W + 80 || d.y < cam.y - 80 || d.y > cam.y + H + 80) continue;
    const s = d.s;
    ctx.save(); ctx.translate(d.x, d.y); ctx.scale(s, s);
    switch (d.type) {
      case 'cart': ctx.fillStyle = '#6B4226'; ctx.fillRect(-20, -10, 40, 20); ctx.fillStyle = '#3A3A44'; ctx.beginPath(); ctx.arc(-12, 12, 6, 0, Math.PI * 2); ctx.arc(12, 12, 6, 0, Math.PI * 2); ctx.fill(); break;
      case 'rail': ctx.strokeStyle = '#55555F'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-30, -6); ctx.lineTo(30, -6); ctx.moveTo(-30, 6); ctx.lineTo(30, 6); ctx.stroke(); ctx.lineWidth = 2; for (let i = -24; i <= 24; i += 12) { ctx.beginPath(); ctx.moveTo(i, -8); ctx.lineTo(i, 8); ctx.stroke(); } break;
      case 'beam': ctx.fillStyle = '#6B4226'; ctx.fillRect(-4, -26, 8, 52); break;
      case 'ore': ctx.fillStyle = '#FFC53D'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-12 + i * 8, (i % 2 ? 4 : -4), 3, 0, Math.PI * 2); ctx.fill(); } break;
      case 'barrel': ctx.fillStyle = '#6B4226'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#3A3A44'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.stroke(); break;
      case 'pick': ctx.strokeStyle = '#8A5A2B'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-12, 12); ctx.lineTo(12, -12); ctx.stroke(); ctx.strokeStyle = '#9AA0A6'; ctx.beginPath(); ctx.moveTo(2, -14); ctx.quadraticCurveTo(14, -18, 20, -8); ctx.stroke(); break;
      case 'crystal': { const glow = 0.7 + 0.3 * Math.sin(t * 2 + d.ph); ctx.fillStyle = 'rgba(79,209,197,' + glow + ')'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 10 - 5, 12); ctx.lineTo(i * 10, -14 - Math.abs(i) * -6); ctx.lineTo(i * 10 + 5, 12); ctx.closePath(); ctx.fill(); } break; }
      case 'stalactite': ctx.fillStyle = '#4A4238'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 12 - 5, -20); ctx.lineTo(i * 12, 4); ctx.lineTo(i * 12 + 5, -20); ctx.closePath(); ctx.fill(); } break;
      case 'pillar': ctx.fillStyle = '#4A4238'; ctx.fillRect(-10, -30, 20, 60); ctx.fillStyle = '#6B5D4F'; ctx.fillRect(-12, -32, 24, 6); break;
      case 'rubble': ctx.fillStyle = '#55555F'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-14 + (i % 3) * 12, -6 + Math.floor(i / 3) * 12, 4, 0, Math.PI * 2); ctx.fill(); } break;
      case 'lavaCrack': ctx.strokeStyle = 'rgba(255,107,53,' + (0.6 + 0.3 * Math.sin(t * 3 + d.ph)) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(-8, -6); ctx.lineTo(6, 4); ctx.lineTo(24, -2); ctx.stroke(); break;
      case 'emberVent': ctx.fillStyle = '#2E2A26'; ctx.beginPath(); ctx.ellipse(0, 0, 16, 8, 0, 0, Math.PI * 2); ctx.fill(); if (Math.sin(t * 2 + d.ph) > 0.6) { ctx.fillStyle = '#FFB703'; ctx.beginPath(); ctx.arc(0, -6, 3, 0, Math.PI * 2); ctx.fill(); } break;
      case 'bone': ctx.strokeStyle = '#E8E0D0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-14, 4); ctx.lineTo(10, -4); ctx.moveTo(12, -4); ctx.lineTo(16, -8); ctx.stroke(); break;
      case 'brazier': ctx.fillStyle = '#3A3A44'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI); ctx.fill(); ctx.fillStyle = '#FF7A29'; ctx.beginPath(); ctx.ellipse(0, -4, 8, 10 + 3 * Math.sin(t * 5 + d.ph), 0, 0, Math.PI * 2); ctx.fill(); break;
      case 'rug': ctx.fillStyle = '#7A1F1F'; ctx.fillRect(-50, -20, 100, 40); ctx.strokeStyle = '#FFC53D'; ctx.lineWidth = 2; ctx.strokeRect(-50, -20, 100, 40); break;
    }
    ctx.restore();
  }
}

function drawFurniture(ctx, G) {
  const L = G.level, cam = G.cam;
  const inView = (x, y) => x > cam.x - 80 && x < cam.x + W + 80 && y > cam.y - 80 && y < cam.y + H + 80;
  if (L.stairs && inView(L.stairs.x, L.stairs.y)) {
    ctx.fillStyle = '#8A7B6B';
    for (let i = 0; i < 4; i++) ctx.fillRect(L.stairs.x - 30 + i * 4, L.stairs.y - 20 + i * 10, 60 - i * 8, 8);
    ctx.fillStyle = '#FFC53D'; ctx.font = 'bold 22px Arial'; ctx.textAlign = 'center';
    ctx.fillText('▼', L.stairs.x, L.stairs.y - 26 + Math.sin(performance.now() / 300) * 3);
  }
  if (L.portal && inView(L.portal.x, L.portal.y)) {
    const a = L.portal.active ? 0.8 : 0.25;
    const g = ctx.createRadialGradient(L.portal.x, L.portal.y, 4, L.portal.x, L.portal.y, 60);
    g.addColorStop(0, 'rgba(255,209,102,' + a + ')'); g.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(L.portal.x, L.portal.y, 60, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = L.portal.active ? '#FFC53D' : '#55555F';
    ctx.beginPath(); ctx.ellipse(L.portal.x, L.portal.y, 26, 40, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0B0B12'; ctx.font = 'bold 13px Arial'; ctx.textAlign = 'center';
    ctx.fillText(L.portal.active ? '出口' : '封印', L.portal.x, L.portal.y + 4);
  }
  if (L.chest && inView(L.chest.x, L.chest.y)) {
    ctx.fillStyle = '#6B4226'; ctx.fillRect(L.chest.x - 24, L.chest.y - 14, 48, 28);
    ctx.fillStyle = '#FFC53D'; ctx.fillRect(L.chest.x - 3, L.chest.y - 14, 6, 28);
    if (L.chest.opened) { ctx.fillStyle = '#3A2A16'; ctx.fillRect(L.chest.x - 24, L.chest.y - 26, 48, 12); }
    if (L.chest.locked && !L.chest.opened) { ctx.fillStyle = '#FFC53D'; ctx.font = '16px Arial'; ctx.textAlign = 'center'; ctx.fillText('🔒', L.chest.x, L.chest.y - 20); }
  }
  if (L.shop && inView(L.shop.x, L.shop.y)) {
    ctx.fillStyle = '#2E4A6B'; ctx.fillRect(L.shop.x - 26, L.shop.y - 30, 52, 60);
    ctx.fillStyle = '#FFC53D'; ctx.font = 'bold 12px Arial'; ctx.textAlign = 'center'; ctx.fillText('补给', L.shop.x, L.shop.y - 8);
    ctx.fillStyle = '#5BC85B'; ctx.fillRect(L.shop.x - 18, L.shop.y + 6, 36, 16);
    ctx.fillStyle = '#0B0B12'; ctx.font = '10px Arial'; ctx.fillText('SHOP', L.shop.x, L.shop.y + 18);
  }
  if (L.fountain && inView(L.fountain.x, L.fountain.y)) {
    const pulse = 0.25 + 0.1 * Math.sin(performance.now() / 400);
    const g = ctx.createRadialGradient(L.fountain.x, L.fountain.y, 4, L.fountain.x, L.fountain.y, L.fountain.r);
    g.addColorStop(0, 'rgba(91,200,91,' + pulse + ')'); g.addColorStop(1, 'rgba(91,200,91,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(L.fountain.x, L.fountain.y, L.fountain.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5BC85B'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(L.fountain.x, L.fountain.y, 22, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#5BC85B'; ctx.font = '18px Arial'; ctx.textAlign = 'center'; ctx.fillText('+', L.fountain.x, L.fountain.y + 6);
  }
  for (const s of L.spikes) {
    if (!inView(s.x, s.y)) continue;
    if (s.state === 'warn') { ctx.fillStyle = 'rgba(229,72,77,0.4)'; ctx.fillRect(s.x - 20, s.y - 20, 40, 40); }
    ctx.fillStyle = '#8A8A8A';
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      ctx.beginPath(); ctx.moveTo(s.x + i * 12 - 4, s.y + j * 12 + 6); ctx.lineTo(s.x + i * 12, s.y + j * 12 - 8); ctx.lineTo(s.x + i * 12 + 4, s.y + j * 12 + 6); ctx.closePath(); ctx.fill();
    }
  }
}

function drawDrops(ctx, G) {
  const cam = G.cam, t = performance.now() / 1000;
  for (const d of G.drops) {
    if (d.x < cam.x - 40 || d.x > cam.x + W + 40 || d.y < cam.y - 40 || d.y > cam.y + H + 40) continue;
    const bob = Math.sin(t * 3 + d.t * 5) * 2;
    const col = d.kind === 'gold' ? '#FFC53D' : d.kind === 'potion' || d.kind === 'bigPotion' ? '#E5484D' : d.kind === 'weapon' ? '#7AC74F' : d.kind === 'heart' ? '#FFB703' : '#FFC53D';
    const g = ctx.createRadialGradient(d.x, d.y, 2, d.x, d.y, 18);
    g.addColorStop(0, col + '55'); g.addColorStop(1, col + '00');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(d.x, d.y, 18, 0, Math.PI * 2); ctx.fill();
    if (d.kind === 'gold') {
      ctx.fillStyle = '#FFC53D'; ctx.beginPath(); ctx.arc(d.x, d.y + bob, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#B8860B'; ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center'; ctx.fillText('G', d.x, d.y + bob + 3);
    } else if (d.kind === 'heart') {
      const pulse = 1 + 0.15 * Math.sin(t * 4);
      ctx.save(); ctx.translate(d.x, d.y + bob); ctx.scale(pulse, pulse);
      ctx.fillStyle = '#FFB703'; ctx.beginPath(); ctx.arc(-5, -2, 8, 0, Math.PI * 2); ctx.arc(5, -2, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(0, 14); ctx.lineTo(12, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (d.kind === 'weapon') {
      drawItemIcon(ctx, d.weaponId, d.x, d.y + bob, 28);
      ctx.fillStyle = '#FFFFFF'; ctx.font = '11px Arial'; ctx.textAlign = 'center';
      ctx.fillText(WEAPONS[d.weaponId].name + ' Lv' + d.level, d.x, d.y + bob + 22);
    } else if (d.kind === 'gear') {
      drawItemIcon(ctx, d.gearId, d.x, d.y + bob);
      ctx.fillStyle = '#FFFFFF'; ctx.font = '11px Arial'; ctx.textAlign = 'center';
      ctx.fillText(GEAR[d.gearId].name, d.x, d.y + bob + 22);
    } else if (d.kind === 'key') {
      ctx.fillStyle = '#FFC53D'; ctx.font = '20px Arial'; ctx.textAlign = 'center'; ctx.fillText('🗝', d.x, d.y + bob + 6);
    } else {
      drawItemIcon(ctx, d.kind, d.x, d.y + bob);
    }
  }
}

function drawShadow(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.7, r, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
}
function hpBar(ctx, x, y, w, frac, big) {
  ctx.fillStyle = '#7A1F1F'; ctx.fillRect(x - w / 2, y, w, 4);
  ctx.fillStyle = '#5BC85B'; ctx.fillRect(x - w / 2, y, w * Math.max(0, frac), 4);
}
function flashOverlay(ctx, draw, x, y) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.55; ctx.fillStyle = '#FFFFFF';
  draw();
  ctx.restore();
}
function drawMonster(ctx, G, m) {
  const cam = G.cam;
  if (m.x < cam.x - 60 || m.x > cam.x + W + 60 || m.y < cam.y - 60 || m.y > cam.y + H + 60) return;
  const t = performance.now() / 1000;
  let scale = 1;
  if (m.spawnT > 0) scale = 1 - (m.spawnT / 0.4) * 0.6;
  if (m.dyingT > 0) scale = Math.max(0.05, m.dyingT / 0.2);
  ctx.save(); ctx.translate(m.x, m.y); ctx.scale(scale, scale);
  drawShadow(ctx, 0, 0, m.r);
  const bob = m.type === 'bat' ? Math.sin(t * 3 + m.wingPh) * 6 : 0;
  ctx.translate(0, bob);
  if (m.type === 'rat') {
    const wob = Math.sin(t * 8 + m.x) * 2;
    ctx.fillStyle = '#D99A8A'; ctx.beginPath(); ctx.moveTo(-m.r + 4, 0); ctx.quadraticCurveTo(-m.r - 16, 6, -m.r - 12, 14); ctx.stroke(); ctx.fillStyle = '#D99A8A'; ctx.fillRect(-m.r - 14, 10, 3, 8);
    ctx.fillStyle = '#8A7B6B'; ctx.beginPath(); ctx.arc(wob, 0, m.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6B5D4F';
    ctx.beginPath(); ctx.moveTo(-8, -m.r + 2); ctx.lineTo(-4, -m.r - 8); ctx.lineTo(0, -m.r + 2); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(2, -m.r + 2); ctx.lineTo(6, -m.r - 8); ctx.lineTo(10, -m.r + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#E5484D'; ctx.beginPath(); ctx.arc(-5, -3, 2, 0, Math.PI * 2); ctx.arc(5, -3, 2, 0, Math.PI * 2); ctx.fill();
  } else if (m.type === 'stone') {
    const jolt = Math.sin(t * 4 + m.x) * 2;
    ctx.translate(0, jolt);
    ctx.fillStyle = '#7D7D8A'; ctx.fillRect(-18, -20, 36, 40);
    ctx.strokeStyle = '#55555F'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-10, -18); ctx.lineTo(-4, -4); ctx.lineTo(-12, 8); ctx.moveTo(8, -16); ctx.lineTo(4, 2); ctx.lineTo(12, 14); ctx.stroke();
    ctx.fillStyle = '#FFC53D'; ctx.fillRect(-10, -10, 6, 6); ctx.fillRect(4, -10, 6, 6);
    ctx.fillStyle = '#7D7D8A'; ctx.fillRect(-26, -6, 8, 16); ctx.fillRect(18, -6, 8, 16);
  } else if (m.type === 'bat') {
    const flap = Math.sin(t * 12 + m.wingPh) * 0.6;
    ctx.fillStyle = '#FF7A29';
    ctx.save(); ctx.rotate(-0.5 - flap); ctx.beginPath(); ctx.ellipse(-16, 0, 12, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.save(); ctx.rotate(0.5 + flap); ctx.beginPath(); ctx.ellipse(16, 0, 12, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#6C4A8A'; ctx.beginPath(); ctx.arc(0, 0, m.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFE066'; ctx.beginPath(); ctx.arc(-4, -2, 2, 0, Math.PI * 2); ctx.arc(4, -2, 2, 0, Math.PI * 2); ctx.fill();
  } else if (m.type === 'slime' || m.type === 'mini') {
    const sq = m.hopPhase === 1 ? 1.25 : m.hopPhase === 2 ? 0.8 : 1 + 0.08 * Math.sin(t * 4);
    ctx.scale(sq, 1 / sq);
    ctx.fillStyle = 'rgba(79,209,197,0.7)';
    ctx.beginPath(); ctx.arc(0, 0, m.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(-5, -3, 2.5, 0, Math.PI * 2); ctx.arc(4, -6, 2.5, 0, Math.PI * 2); ctx.arc(2, 4, 2.5, 0, Math.PI * 2); ctx.fill();
  } else if (m.type === 'beetle') {
    const legSwing = Math.sin(t * 10 + m.x) * 3;
    ctx.strokeStyle = '#2B2B2B'; ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(i * 8, -6); ctx.lineTo(i * 8 + legSwing, -14); ctx.moveTo(i * 8, 6); ctx.lineTo(i * 8 - legSwing, 14); ctx.stroke();
    }
    ctx.fillStyle = m.state === 'windup' ? '#C04040' : '#A83232';
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#E8B84B'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(-6, 8); ctx.moveTo(6, -8); ctx.lineTo(6, 8); ctx.stroke();
    ctx.fillStyle = '#2B2B2B';
    ctx.beginPath(); ctx.moveTo(12, -4); ctx.lineTo(22, -8); ctx.lineTo(22, 0); ctx.lineTo(12, 4); ctx.closePath(); ctx.fill();
    if (m.state === 'windup') { ctx.fillStyle = '#FFC53D'; ctx.beginPath(); ctx.arc(20, -4, 3, 0, Math.PI * 2); ctx.fill(); }
    if (m.state === 'stunned') {
      ctx.fillStyle = '#FFC53D'; ctx.font = '12px Arial'; ctx.textAlign = 'center';
      ctx.fillText('★ ★ ★', 0, -m.r - 10);
    }
  }
  if (m.elite) {
    ctx.strokeStyle = '#FFC53D'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, m.r + 3, 0, Math.PI * 2); ctx.stroke();
  }
  if (m.flashT > 0) { ctx.globalAlpha = 0.6; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(0, 0, m.r, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
  ctx.restore();
  // HP bar always drawn (P2-11)
  hpBar(ctx, m.x, m.y - m.r - 12, 28 * (m.elite ? 1.6 : 1), m.hp / m.maxHp);
  if (m.elite) { ctx.fillStyle = '#FFC53D'; ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center'; ctx.fillText('精英', m.x, m.y - m.r - 16); }
}

// Boss v2 (DESIGN 13.1): layered basalt shell, magma cracks, shoulder plates, crown,
// three-layer core, rock fists, slit eyes, ember aura.
function drawBoss(ctx, G) {
  const b = G.boss;
  if (!b || b.dead || !b.active) return;
  const t = performance.now() / 1000;
  const rise = b.riseT > 0 ? (b.riseT / 0.6) * 50 : 0;
  const breathe = 0.5 + 0.5 * Math.sin(t * (Math.PI * 2 / 0.4));
  const heart = 1 + 0.12 * Math.sin(t * (Math.PI * 2 / 0.8));
  ctx.save(); ctx.translate(b.x, b.y + rise);
  // foot aura
  const aura = ctx.createRadialGradient(0, 50, 4, 0, 50, 70);
  aura.addColorStop(0, 'rgba(255,60,40,0.15)'); aura.addColorStop(1, 'rgba(255,60,40,0)');
  ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, 50, 70, 0, Math.PI * 2); ctx.fill();
  drawShadow(ctx, 0, 30, 46);
  const windup = b.state === 'slamWindup';
  const shakeX = b.dying ? (Math.random() - 0.5) * 4 : 0;
  ctx.translate(shakeX, 0);
  // arms (behind body): rock fists
  for (const side of [-1, 1]) {
    const lift = windup ? -26 : 0;
    ctx.save(); ctx.translate(side * 52, -6 + lift);
    ctx.fillStyle = '#3A3A44'; ctx.fillRect(-15, -22, 30, 44);
    ctx.fillStyle = '#2E2E38'; ctx.fillRect(-18, 18, 36, 22); // fist bigger than forearm
    ctx.fillStyle = '#FF6B35';
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(i * 11, 32, 3.5, 0, Math.PI * 2); ctx.fill(); }
    if (windup) { ctx.strokeStyle = '#FF8C00'; ctx.lineWidth = 4; ctx.strokeRect(-18, -22, 36, 64); }
    ctx.restore();
  }
  // body shell
  ctx.fillStyle = '#2E2E38';
  ctx.beginPath(); ctx.roundRect(-45, -55, 90, 110, 16); ctx.fill();
  // magma cracks (seeded pseudo-random per boss)
  ctx.strokeStyle = 'rgba(255,107,53,' + (0.5 + 0.4 * breathe) + ')'; ctx.lineWidth = 2.5;
  const s = b.crackSeed;
  const cracks = [[-30, -40, -12, -10, -26, 20], [28, -44, 10, -16, 22, 8], [-8, -50, -2, -24, -14, -2], [34, 10, 12, 30, 30, 48], [-34, 6, -16, 26, -28, 44]];
  for (const c of cracks) {
    ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[2], c[3]); ctx.lineTo(c[4], c[5]); ctx.stroke();
  }
  // lava dots at crack crossings
  ctx.fillStyle = '#FFB703';
  for (const [x, y] of [[-12, -10], [10, -16], [12, 30]]) { ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill(); }
  // shoulder plates
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#3A3A44';
    ctx.beginPath(); ctx.moveTo(side * 34, -52); ctx.lineTo(side * 56, -44); ctx.lineTo(side * 52, -28); ctx.lineTo(side * 32, -34); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#FF6B35'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  // crown: 5 spikes
  for (let i = -2; i <= 2; i++) {
    const sway = Math.sin(t * 2 + i) * 2;
    const grad = ctx.createLinearGradient(0, -70, 0, -52);
    grad.addColorStop(0, '#FFC53D'); grad.addColorStop(1, '#FF7A29');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(i * 14 - 5 + sway, -52); ctx.lineTo(i * 14 + sway, -72 - (2 - Math.abs(i)) * 3); ctx.lineTo(i * 14 + 5 + sway, -52); ctx.closePath(); ctx.fill();
  }
  // eyes: horizontal magma slits
  const eyeCol = b.enraged ? '#E5484D' : '#FF8C00';
  ctx.fillStyle = eyeCol;
  ctx.fillRect(-24, -44, b.enraged ? 16 : 12, 3);
  ctx.fillRect(8, -44, b.enraged ? 16 : 12, 3);
  // chest core: three concentric circles + rays
  ctx.save(); ctx.translate(0, 0); ctx.scale(heart, heart);
  const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
  cg.addColorStop(0, 'rgba(255,179,3,0.9)'); cg.addColorStop(0.6, 'rgba(255,107,53,0.5)'); cg.addColorStop(1, 'rgba(255,107,53,0)');
  ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FFB703'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FFF3B0'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,179,3,0.3)'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    const a = t + (i * Math.PI) / 2;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 20, Math.sin(a) * 20); ctx.lineTo(Math.cos(a) * 28, Math.sin(a) * 28); ctx.stroke();
  }
  if (b.flashT > 0) { ctx.globalAlpha = 0.5; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.roundRect(-45, -55, 90, 110, 16); ctx.fill(); ctx.globalAlpha = 1; }
  ctx.restore();
  // slam ground cracks while the shockwave expands
  for (const w of G.shockwaves) {
    ctx.strokeStyle = 'rgba(255,107,53,' + (1 - w.t / w.dur) + ')'; ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      ctx.beginPath(); ctx.moveTo(b.x + Math.cos(a) * 20, b.y + 40 + Math.sin(a) * 14);
      ctx.lineTo(b.x + Math.cos(a) * w.r, b.y + 40 + Math.sin(a) * w.r * 0.7); ctx.stroke();
    }
  }
  hpBar(ctx, b.x, b.y - 78, 90, b.hp / b.maxHp);
}

function drawPlayer(ctx, G) {
  const p = G.player, cam = G.cam;
  if (p.dead && p.deathT > 0.8) return;
  const t = performance.now() / 1000;
  ctx.save(); ctx.translate(p.x, p.y);
  drawShadow(ctx, 0, 0, 16);
  if (p.dead) {
    ctx.fillStyle = '#55555F'; ctx.beginPath(); ctx.ellipse(0, 4, 20, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFC53D'; ctx.beginPath(); ctx.arc(26, 10, 8, 0, Math.PI); ctx.fill();
    ctx.restore(); return;
  }
  const bob = p.moving ? Math.sin(p.walkPh) * 2 : 0;
  ctx.translate(0, bob);
  // cloak
  ctx.fillStyle = '#2B4C7E'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#243F6B'; ctx.beginPath(); ctx.ellipse(0, 10, 12, 6, 0, 0, Math.PI); ctx.fill();
  // face + miner hat
  ctx.fillStyle = '#E8B88A'; ctx.beginPath(); ctx.arc(0, -4, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FFC53D'; ctx.beginPath(); ctx.arc(0, -8, 10, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#FFF3B0'; ctx.beginPath(); ctx.arc(Math.cos(p.facing) * 4, -10 + Math.sin(p.facing) * 2, 3, 0, Math.PI * 2); ctx.fill();
  // lantern in the off hand
  const la = p.facing + Math.PI * 0.7;
  ctx.strokeStyle = '#8A5A2B'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(Math.cos(la) * 10, Math.sin(la) * 10); ctx.lineTo(Math.cos(la) * 20, Math.sin(la) * 20 + 4); ctx.stroke();
  ctx.fillStyle = '#FFD166'; ctx.beginPath(); ctx.arc(Math.cos(la) * 20, Math.sin(la) * 20 + 6, 4, 0, Math.PI * 2); ctx.fill();
  // weapon in the facing hand
  const wa = p.facing;
  const w = p.sel < 2 ? weaponStats(p.weapons[p.sel]) : null;
  ctx.save(); ctx.translate(Math.cos(wa) * 16, Math.sin(wa) * 16); ctx.rotate(wa);
  if (p.sel === 0) {
    ctx.strokeStyle = '#8A5A2B'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(16, 0); ctx.stroke();
    ctx.strokeStyle = '#9AA0A6'; ctx.beginPath(); ctx.moveTo(14, -6); ctx.quadraticCurveTo(22, 0, 14, 6); ctx.stroke();
  } else if (p.sel === 1) {
    ctx.strokeStyle = '#6B4226'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(14, 0); ctx.stroke();
    ctx.strokeStyle = '#C0C0C0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(12, -2); ctx.lineTo(22, -2); ctx.stroke();
  } else {
    ctx.fillStyle = '#7AC74F'; ctx.beginPath(); ctx.arc(8, 0, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // swing arc
  if (p.swingT > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.arc(0, 0, 70, p.swingAng - Math.PI / 4, p.swingAng + Math.PI / 4); ctx.closePath(); ctx.fill();
  }
  // victory: holding the Ember Heart aloft
  if (G.screen === 'victory') {
    const hg = ctx.createRadialGradient(0, -34, 2, 0, -34, 26);
    hg.addColorStop(0, 'rgba(255,179,3,0.9)'); hg.addColorStop(1, 'rgba(255,179,3,0)');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(0, -34, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFB703';
    ctx.beginPath(); ctx.arc(-5, -36, 7, 0, Math.PI * 2); ctx.arc(5, -36, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-11, -34); ctx.lineTo(0, -22); ctx.lineTo(11, -34); ctx.closePath(); ctx.fill();
  }
  if (p.hurtT > 0) { ctx.globalAlpha = 0.55; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
  ctx.restore();
}

function drawFloorHints(ctx, G) {
  const L = G.level, p = G.player;
  ctx.textAlign = 'center';
  if (G.floor === 1 && G.screen !== 'title') {
    const ent = L.rooms[L.entranceId];
    if (p.x > ent.x && p.x < ent.x + ent.w && p.y > ent.y && p.y < ent.y + ent.h) {
      ctx.fillStyle = 'rgba(255,209,102,0.9)'; ctx.font = '16px Arial';
      ctx.fillText('WASD 移动 / 鼠标瞄准 / 左键攻击', ent.x + ent.w / 2, ent.y + 120);
      ctx.fillText('按 E 拾取 / 按 Q 使用道具 / Shift 冲刺', ent.x + ent.w / 2, ent.y + 146);
      ctx.fillText('按 M 切换小地图 / Esc 暂停', ent.x + ent.w / 2, ent.y + 172);
    }
  }
  if (G.floor === 3 && G.boss && !G.boss.dead) {
    const br = L.rooms[L.bossRoomId];
    ctx.fillStyle = 'rgba(255,209,102,0.9)'; ctx.font = '15px Arial';
    ctx.fillText('躲开火球，趁它砸地后僵直时攻击胸口核心', br.x + br.w / 2, br.y + br.h - 120);
  }
}

function buildStaticLights(G) {
  if (staticLevel === G.level) return;
  staticLevel = G.level;
  const L = G.level;
  staticCanvas = document.createElement('canvas');
  staticCanvas.width = L.tw * TILE; staticCanvas.height = L.th * TILE;
  const c = staticCanvas.getContext('2d');
  const hole = (x, y, r, a, col) => {
    const g = c.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,' + a + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  };
  for (const t of L.torches) hole(t.x, t.y, 140, 0.55, '#FFB703');
  for (const d of L.decor) {
    if (d.type === 'crystal') hole(d.x, d.y, 55, 0.35, '#4FD1C5');
    else if (d.type === 'lavaCrack') hole(d.x, d.y, 50, 0.3, '#FF6B35');
    else if (d.type === 'brazier') hole(d.x, d.y, 60, 0.4, '#FF7A29');
    else if (d.type === 'emberVent') hole(d.x, d.y, 40, 0.25, '#FF6B35');
  }
}

function drawWorld(ctx, G) {
  const cam = G.cam;
  const shx = G.shake.t > 0 ? (Math.random() - 0.5) * G.shake.mag * 2 : 0;
  const shy = G.shake.t > 0 ? (Math.random() - 0.5) * G.shake.mag * 2 : 0;
  ctx.save();
  ctx.translate(-cam.x + shx, -cam.y + shy);
  drawTiles(ctx, G);
  drawDecor(ctx, G);
  drawFurniture(ctx, G);
  drawDrops(ctx, G);
  // lava pools
  for (const pool of G.lavaPools) {
    ctx.fillStyle = 'rgba(255,107,53,0.5)';
    ctx.beginPath(); ctx.arc(pool.x, pool.y, pool.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFB703'; ctx.beginPath(); ctx.arc(pool.x, pool.y, pool.r * 0.5, 0, Math.PI * 2); ctx.fill();
  }
  for (const m of G.monsters) if (m.active && !m.dead) drawMonster(ctx, G, m);
  drawBoss(ctx, G);
  drawPlayer(ctx, G);
  // rocks (boss death debris)
  for (const r of G.rocks) {
    ctx.fillStyle = '#4A4A55'; ctx.fillRect(r.x - r.s / 2, r.y - r.s / 2, r.s, r.s);
    ctx.fillStyle = '#FF6B35'; ctx.fillRect(r.x - r.s / 2, r.y - r.s / 2, r.s, 3);
  }
  // projectiles
  for (const pr of G.projectiles) {
    if (pr.thrown) { ctx.fillStyle = '#7AC74F'; ctx.beginPath(); ctx.arc(pr.x, pr.y, 7, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#FF7A29'; ctx.beginPath(); ctx.arc(pr.x, pr.y - 3, 3, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(pr.x - pr.vx * 0.03, pr.y - pr.vy * 0.03); ctx.lineTo(pr.x, pr.y); ctx.stroke(); ctx.fillStyle = '#C0C0C0'; ctx.beginPath(); ctx.arc(pr.x, pr.y, 3, 0, Math.PI * 2); ctx.fill(); }
  }
  for (const e of G.eprojectiles) {
    ctx.fillStyle = e.color; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFF3B0'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 0.45, 0, Math.PI * 2); ctx.fill();
  }
  // particles / rings / floaters
  for (const pt of G.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color; ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
  for (const r of G.rings) {
    ctx.strokeStyle = r.color; ctx.globalAlpha = 1 - r.t / r.dur; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of G.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / f.dur);
    ctx.font = 'bold ' + f.size + 'px Arial';
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  drawFloorHints(ctx, G);
  ctx.restore();
}

function drawLighting(ctx, G) {
  if (!lightCanvas) { lightCanvas = document.createElement('canvas'); lightCanvas.width = W; lightCanvas.height = H; }
  buildStaticLights(G);
  const lc = lightCanvas.getContext('2d');
  lc.clearRect(0, 0, W, H);
  lc.fillStyle = 'rgba(4,4,10,0.9)';
  lc.fillRect(0, 0, W, H);
  lc.globalCompositeOperation = 'destination-out';
  lc.drawImage(staticCanvas, -G.cam.x, -G.cam.y);
  const p = G.player;
  const pr = playerLightRadius(G);
  const g = lc.createRadialGradient(p.x - G.cam.x, p.y - G.cam.y, 10, p.x - G.cam.x, p.y - G.cam.y, pr);
  g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.6, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  lc.fillStyle = g; lc.beginPath(); lc.arc(p.x - G.cam.x, p.y - G.cam.y, pr, 0, Math.PI * 2); lc.fill();
  if (G.boss && G.boss.active && !G.boss.dead) {
    const bg = lc.createRadialGradient(G.boss.x - G.cam.x, G.boss.y - G.cam.y, 4, G.boss.x - G.cam.x, G.boss.y - G.cam.y, 90);
    bg.addColorStop(0, 'rgba(255,255,255,0.7)'); bg.addColorStop(1, 'rgba(255,255,255,0)');
    lc.fillStyle = bg; lc.beginPath(); lc.arc(G.boss.x - G.cam.x, G.boss.y - G.cam.y, 90, 0, Math.PI * 2); lc.fill();
  }
  for (const d of G.drops) if (d.kind === 'heart') {
    const hg = lc.createRadialGradient(d.x - G.cam.x, d.y - G.cam.y, 4, d.x - G.cam.x, d.y - G.cam.y, 90);
    hg.addColorStop(0, 'rgba(255,255,255,0.8)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    lc.fillStyle = hg; lc.beginPath(); lc.arc(d.x - G.cam.x, d.y - G.cam.y, 90, 0, Math.PI * 2); lc.fill();
  }
  lc.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
}

function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
}
function statsPanel(ctx, G, y) {
  panelBig(ctx, 440, y, 400, 130);
  ctx.fillStyle = '#FFFFFF'; ctx.font = '16px Arial'; ctx.textAlign = 'left';
  ctx.fillText('用时  ' + fmtTime(G.time), 470, y + 34);
  ctx.fillText('击杀  ' + G.kills, 470, y + 62);
  ctx.fillText('拾取金币  ' + G.stats.gold, 470, y + 90);
  ctx.fillStyle = '#FFC53D'; ctx.font = 'bold 18px Arial';
  ctx.fillText('得分  ' + G.score, 640, y + 62);
  if (G.best.time !== null && G.screen === 'victory') {
    ctx.fillStyle = '#B8B8C0'; ctx.font = '13px Arial';
    ctx.fillText('最快通关  ' + fmtTime(G.best.time), 640, y + 90);
  }
}

function drawTitle(ctx, G) {
  drawWorld(ctx, G);
  drawLighting(ctx, G);
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(11,11,18,0.55)'); grad.addColorStop(1, 'rgba(11,11,18,0.75)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFC53D'; ctx.font = 'bold 48px Arial';
  ctx.fillText('EMBERDEEP DELVE', W / 2, 180);
  ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 32px Arial';
  ctx.fillText('烬 渊 探 险', W / 2, 224);
  ctx.fillStyle = '#D8D8E0'; ctx.font = '18px Arial';
  ctx.fillText('深入烬渊，带回余烬之心', W / 2, 258);
  btn(ctx, 'start', W / 2 - 110, 300, 220, 52, '开始探险', true);
  btn(ctx, 'howto', W / 2 - 110, 366, 220, 52, '操作说明', false);
  btn(ctx, 'volume', W / 2 - 110, 432, 220, 52, '音量：' + Math.round(G.volume * 100) + '%', false);
  if (G.best.score > 0) {
    ctx.fillStyle = '#B8B8C0'; ctx.font = '14px Arial';
    ctx.fillText('最高分 ' + G.best.score + (G.best.time !== null ? ' · 最快通关 ' + fmtTime(G.best.time) : ''), W / 2, 520);
  }
  // demo rats wander the entrance room behind the title
  for (const r of G.demoRats) drawMonster(ctx, G, { ...r, type: 'rat', hp: 30, maxHp: 30, spawnT: 0, dyingT: 0, dead: false, active: true, flashT: 0, elite: false, wingPh: 0, hopPhase: 0, state: 'approach' });
  if (G.showHowto) {
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, 0, W, H);
    panelBig(ctx, 390, 150, 500, 420);
    ctx.fillStyle = '#FFC53D'; ctx.font = 'bold 22px Arial'; ctx.textAlign = 'center';
    ctx.fillText('操作说明', W / 2, 190);
    ctx.fillStyle = '#FFFFFF'; ctx.font = '15px Arial'; ctx.textAlign = 'left';
    const lines = ['WASD / 方向键：移动', '鼠标：瞄准，左键攻击（按住连发）', 'Shift：冲刺（消耗体力）', 'E：拾取 / 下楼 / 开宝箱', 'Q / 右键：使用道具（血瓶 / 炸弹）', '1 / 2：切换武器，3：切换道具，滚轮也可切换', 'M：小地图（小 / 大 / 关）', 'Esc / P：暂停'];
    lines.forEach((l, i) => ctx.fillText(l, 420, 226 + i * 32));
    ctx.fillStyle = '#D8D8E0'; ctx.font = '14px Arial';
    ctx.fillText('清光房间里的怪物，铁栅栏才会升起。', 420, 226 + lines.length * 32 + 8);
    ctx.fillText('打通 3 层，击败熔核巨像，带回余烬之心。', 420, 226 + lines.length * 32 + 34);
    btn(ctx, 'closeHowto', W / 2 - 80, 500, 160, 44, '知道了', true);
  }
}

function drawIntro(ctx, G) {
  drawWorld(ctx, G);
  drawLighting(ctx, G);
  ctx.fillStyle = 'rgba(11,11,18,0.82)'; ctx.fillRect(0, 0, W, H);
  const F = FLOORS[G.floor - 1];
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFC53D'; ctx.font = 'bold 40px Arial';
  ctx.fillText('第 ' + G.floor + ' 层', W / 2, 320);
  ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 28px Arial';
  ctx.fillText(F.name + ' · ' + F.en, W / 2, 366);
  ctx.fillStyle = '#D8D8E0'; ctx.font = '16px Arial';
  ctx.fillText(F.tip, W / 2, 404);
}

function drawPause(ctx, G) {
  drawWorld(ctx, G);
  ctx.fillStyle = 'rgba(11,11,18,0.7)'; ctx.fillRect(0, 0, W, H);
  panelBig(ctx, 440, 180, 400, 360);
  ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 28px Arial'; ctx.textAlign = 'center';
  ctx.fillText('暂停', W / 2, 226);
  btn(ctx, 'resume', W / 2 - 100, 260, 200, 46, '继续', true);
  btn(ctx, 'restart', W / 2 - 100, 318, 200, 46, '重开', false);
  btn(ctx, 'howto2', W / 2 - 100, 376, 200, 46, '操作说明', false);
  btn(ctx, 'totitle', W / 2 - 100, 434, 200, 46, '回标题', false);
  ctx.fillStyle = '#B8B8C0'; ctx.font = '14px Arial';
  ctx.fillText('音量：' + Math.round(G.volume * 100) + '%（点击切换）', W / 2, 510);
  if (G.showHowto) {
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, 0, W, H);
    panelBig(ctx, 390, 150, 500, 420);
    ctx.fillStyle = '#FFC53D'; ctx.font = 'bold 22px Arial'; ctx.textAlign = 'center';
    ctx.fillText('操作说明', W / 2, 190);
    ctx.fillStyle = '#FFFFFF'; ctx.font = '15px Arial'; ctx.textAlign = 'left';
    ['WASD / 方向键：移动', '鼠标：瞄准，左键攻击', 'Shift：冲刺（消耗体力）', 'E：拾取 / 下楼 / 开宝箱', 'Q / 右键：使用道具', '1 / 2 / 3：切换武器 / 道具', 'M：小地图，Esc / P：暂停'].forEach((l, i) => ctx.fillText(l, 420, 226 + i * 32));
    btn(ctx, 'closeHowto', W / 2 - 80, 500, 160, 44, '知道了', true);
  }
}

function drawShop(ctx, G) {
  drawWorld(ctx, G);
  ctx.fillStyle = 'rgba(11,11,18,0.7)'; ctx.fillRect(0, 0, W, H);
  panelBig(ctx, 390, 150, 500, 380);
  ctx.fillStyle = '#FFC53D'; ctx.font = 'bold 24px Arial'; ctx.textAlign = 'center';
  ctx.fillText('矿工补给机', W / 2, 192);
  ctx.fillStyle = '#FFFFFF'; ctx.font = '15px Arial';
  ctx.fillText('金币：' + G.gold, W / 2, 222);
  const offers = [
    { id: 'potion', name: '小血瓶（回 30 血）', price: 20, key: '1' },
    { id: 'bomb', name: '炸弹（40 范围伤害）', price: 15, key: '2' },
    { id: 'weapon', name: '随机武器', price: 60, key: '3' },
  ];
  offers.forEach((o, i) => {
    const y = 250 + i * 64;
    btn(ctx, 'buy' + i, 430, y, 420, 52, o.key + ' · ' + o.name + ' — ' + o.price + ' 金', false);
  });
  btn(ctx, 'closeShop', W / 2 - 80, 460, 160, 44, '关闭（Esc）', true);
}

function drawGameOver(ctx, G, won) {
  drawWorld(ctx, G);
  ctx.fillStyle = won ? 'rgba(60,40,0,0.45)' : 'rgba(11,11,18,0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  if (won) {
    ctx.fillStyle = '#FFC53D'; ctx.font = 'bold 40px Arial';
    ctx.fillText('余烬之心到手了！', W / 2, 160);
    ctx.fillStyle = '#FFFFFF'; ctx.font = '18px Arial';
    ctx.fillText('你活着走出了烬渊。', W / 2, 196);
  } else {
    ctx.fillStyle = '#E5484D'; ctx.font = 'bold 40px Arial';
    ctx.fillText('你倒在了烬渊之中', W / 2, 160);
    ctx.fillStyle = '#D8D8E0'; ctx.font = '18px Arial';
    ctx.fillText('矿灯熄了，但烬渊还在等你。', W / 2, 196);
  }
  statsPanel(ctx, G, 240);
  btn(ctx, 'restart', W / 2 - 110, 420, 220, 52, '再来一次', true);
  btn(ctx, 'totitle', W / 2 - 110, 486, 220, 52, '回标题', false);
}

export function drawGame(ctx, G) {
  buttons = [];
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0B0B12'; ctx.fillRect(0, 0, W, H);
  switch (G.screen) {
    case 'title': drawTitle(ctx, G); break;
    case 'intro': drawIntro(ctx, G); drawHUD(ctx, G); break;
    case 'pause': drawPause(ctx, G); break;
    case 'shop': drawShop(ctx, G); drawHUD(ctx, G); break;
    case 'gameover': drawGameOver(ctx, G, false); break;
    case 'victory': drawGameOver(ctx, G, true); break;
    default:
      drawWorld(ctx, G);
      drawLighting(ctx, G);
      drawHUD(ctx, G);
      drawMinimap(ctx, G);
  }
}
