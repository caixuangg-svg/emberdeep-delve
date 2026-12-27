// HUD: health/stamina, weapon + item slots, floor/gold/score/kills, boss bar,
// pickup prompt, hurt flash, crosshair. All screen-space, never shaken.
import { W, H, FLOORS, WEAPONS, ITEMS, GEAR, clamp } from './config.js';
import { nearestInteractable } from './items.js';
import { weaponStats } from './weapons.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(11,11,18,0.75)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill();
}
function bar(ctx, x, y, w, h, frac, bg, fg) {
  ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(x, y, w, h, 4); ctx.fill();
  if (frac > 0) { ctx.fillStyle = fg; ctx.beginPath(); ctx.roundRect(x, y, w * clamp(frac, 0, 1), h, 4); ctx.fill(); }
}
function drawWeaponIcon(ctx, id, level, x, y, s) {
  ctx.save(); ctx.translate(x, y);
  if (id === 'pick') {
    ctx.strokeStyle = '#8A5A2B'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-8, 10); ctx.lineTo(8, -8); ctx.stroke();
    ctx.strokeStyle = '#9AA0A6'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-12, -8); ctx.quadraticCurveTo(0, -16, 12, -4); ctx.stroke();
  } else if (id === 'crossbow') {
    ctx.strokeStyle = '#6B4226'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.stroke();
    ctx.strokeStyle = '#C0C0C0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-12, -8); ctx.lineTo(12, -8); ctx.stroke();
    ctx.fillStyle = '#C0C0C0'; ctx.fillRect(10, -2, 8, 3);
  } else if (id === 'flask') {
    ctx.fillStyle = '#7AC74F'; ctx.beginPath(); ctx.arc(0, 2, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FF7A29'; ctx.beginPath(); ctx.arc(0, -2, 4, 0, Math.PI * 2); ctx.fill();
  }
  if (level >= 3) { ctx.strokeStyle = '#FFC53D'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, s / 2 - 2, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}
export function drawItemIcon(ctx, id, x, y, s = 28) {
  ctx.save(); ctx.translate(x, y);
  if (id === 'potion' || id === 'bigPotion') {
    const r = id === 'bigPotion' ? 11 : 8;
    ctx.fillStyle = '#E5484D'; ctx.beginPath(); ctx.arc(0, 2, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFC53D'; ctx.fillRect(-3, -r - 4, 6, 5);
  } else if (id === 'bomb') {
    ctx.fillStyle = '#2B2B2B'; ctx.beginPath(); ctx.arc(0, 2, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#FFC53D'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(6, -6); ctx.quadraticCurveTo(12, -12, 10, -14); ctx.stroke();
  } else if (id === 'flask') drawWeaponIcon(ctx, 'flask', 1, 0, 0, s);
  else if (id === 'gold') { ctx.fillStyle = '#FFC53D'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#B8860B'; ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center'; ctx.fillText('G', 0, 3); }
  else if (GEAR[id]) { ctx.fillStyle = GEAR[id].color; ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#0B0B12'; ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center'; ctx.fillText(GEAR[id].name[0], 0, 4); }
  ctx.restore();
}

export function drawHUD(ctx, G) {
  const p = G.player, F = FLOORS[G.floor - 1];
  // health + stamina
  panel(ctx, 16, 14, 276, 46);
  ctx.fillStyle = '#E5484D'; ctx.beginPath(); ctx.arc(36, 31, 8, 0, Math.PI * 2); ctx.fill();
  const hf = p.hp / p.maxHp;
  const hc = hf > 0.5 ? '#5BC85B' : hf > 0.25 ? '#FFC53D' : (Math.floor(performance.now() / 200) % 2 ? '#E5484D' : '#FF7A29');
  bar(ctx, 48, 20, 216, 22, hf, '#7A1F1F', hc);
  ctx.fillStyle = '#FFFFFF'; ctx.font = '14px Arial'; ctx.textAlign = 'left';
  ctx.fillText(Math.ceil(p.hp) + ' / ' + p.maxHp, 48, 36);
  bar(ctx, 48, 48, 216, 8, p.stamina / 100, '#1E3A5F', '#4FD1C5');
  // floor
  ctx.textAlign = 'center'; ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 20px Arial';
  ctx.fillText('第 ' + G.floor + ' 层 · ' + F.name, W / 2, 36);
  ctx.fillStyle = '#B8B8C0'; ctx.font = '12px Arial';
  const cleared = G.level.rooms.filter(r => r.cleared).length;
  ctx.fillText('房间 ' + cleared + ' / ' + G.level.rooms.length + ' 已清理', W / 2, 54);
  // gold / score / kills
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFC53D'; ctx.beginPath(); ctx.arc(W - 118, 28, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.font = '18px Arial';
  ctx.fillText(String(G.gold), W - 100, 34);
  ctx.fillStyle = '#D8D8E0'; ctx.font = '14px Arial';
  ctx.fillText('分数 ' + G.score, W - 100, 56);
  ctx.fillText('击杀 ' + G.kills, W - 100, 78);
  // weapon slots
  for (let i = 0; i < 2; i++) {
    const x = 24 + i * 64, y = 640, sel = p.sel === i;
    panel(ctx, x, y, 56, 56);
    ctx.strokeStyle = sel ? '#FFC53D' : '#55555F'; ctx.lineWidth = sel ? 3 : 1;
    ctx.beginPath(); ctx.roundRect(x, y, 56, 56, 6); ctx.stroke();
    const w = p.weapons[i];
    drawWeaponIcon(ctx, w.id, w.level, x + 28, y + 26, 56);
    ctx.fillStyle = '#FFFFFF'; ctx.font = '11px Arial'; ctx.textAlign = 'center';
    ctx.fillText(WEAPONS[w.id].short + ' Lv' + w.level, x + 28, y + 50);
    ctx.fillStyle = '#8A8A96'; ctx.font = '10px Arial'; ctx.fillText(String(i + 1), x + 8, y + 12);
  }
  // item slots (3); the selected one (key 3 cycles) has the gold border
  for (let i = 0; i < 3; i++) {
    const x = 152 + i * 62, y = 640, sel = p.sel === 2 && p.itemSel === i;
    panel(ctx, x, y, 56, 56);
    ctx.strokeStyle = sel ? '#FFC53D' : '#55555F'; ctx.lineWidth = sel ? 3 : 1;
    ctx.beginPath(); ctx.roundRect(x, y, 56, 56, 6); ctx.stroke();
    const it = p.items[i];
    if (it) {
      drawItemIcon(ctx, it.id, x + 28, y + 24);
      ctx.fillStyle = '#FFFFFF'; ctx.font = '12px Arial'; ctx.textAlign = 'right';
      ctx.fillText('x' + it.count, x + 50, y + 50);
      if (it.id === 'flask') { ctx.fillStyle = '#FFC53D'; ctx.font = '10px Arial'; ctx.textAlign = 'center'; ctx.fillText('Lv' + (it.level || 1), x + 28, y + 12); }
    }
    ctx.fillStyle = '#8A8A96'; ctx.font = '10px Arial'; ctx.textAlign = 'left';
    ctx.fillText(i === 0 ? '3' : '', x + 6, y + 12);
  }
  // pickup prompt
  const it = G.screen === 'play' ? nearestInteractable(G) : null;
  if (it) {
    ctx.textAlign = 'center'; ctx.font = '16px Arial';
    ctx.strokeStyle = 'rgba(0,0,0,0.9)'; ctx.lineWidth = 4;
    ctx.strokeText('[E] ' + it.label, W / 2, 660);
    ctx.fillStyle = '#FFFFFF'; ctx.fillText('[E] ' + it.label, W / 2, 660);
  }
  // boss bar
  if (G.boss && G.boss.active && !G.boss.dead) {
    const b = G.boss;
    ctx.textAlign = 'center'; ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 15px Arial';
    ctx.fillText('熔核巨像', W / 2, 74);
    bar(ctx, W / 2 - 250, 80, 500, 16, b.hp / b.maxHp, '#7A1F1F', '#FF6B35');
    ctx.strokeStyle = '#FFC53D'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(W / 2 - 250, 80, 500, 16, 4); ctx.stroke();
  }
  // toast message
  if (G.msg && G.msg.t > 0) {
    ctx.textAlign = 'center'; ctx.font = 'bold 16px Arial';
    ctx.strokeStyle = 'rgba(0,0,0,0.9)'; ctx.lineWidth = 4;
    ctx.strokeText(G.msg.text, W / 2, 120);
    ctx.fillStyle = G.msg.color; ctx.fillText(G.msg.text, W / 2, 120);
  }
  // hurt flash + low hp pulse
  if (G.hurtFlash > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
    g.addColorStop(0, 'rgba(229,72,77,0)'); g.addColorStop(1, 'rgba(229,72,77,' + (G.hurtFlash * 2.5) + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (p.hp > 0 && p.hp / p.maxHp < 0.25 && G.screen === 'play') {
    const a = 0.12 + 0.08 * Math.sin(performance.now() / 200);
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.8);
    g.addColorStop(0, 'rgba(229,72,77,0)'); g.addColorStop(1, 'rgba(229,72,77,' + a + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  // crosshair + aim line (ranged only)
  if (G.screen === 'play') {
    let aw = null;
    if (p.sel === 2 && p.items[p.itemSel] && p.items[p.itemSel].id === 'flask') aw = weaponStats({ id: 'flask', level: p.items[p.itemSel].level });
    else if (p.sel < 2) aw = weaponStats(p.weapons[p.sel]);
    if (aw && (aw.kind === 'ranged' || aw.kind === 'thrown')) {
      ctx.strokeStyle = 'rgba(255,209,102,0.35)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(p.x - G.cam.x, p.y - G.cam.y);
      ctx.lineTo(p.x - G.cam.x + Math.cos(p.facing) * 220, p.y - G.cam.y + Math.sin(p.facing) * 220); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = '#FFD166'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(G.mouse.x - 8, G.mouse.y); ctx.lineTo(G.mouse.x + 8, G.mouse.y);
    ctx.moveTo(G.mouse.x, G.mouse.y - 8); ctx.lineTo(G.mouse.x, G.mouse.y + 8);
    ctx.stroke();
  }
}
