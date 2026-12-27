// Particles, floating text, screen shake — pure state, drawn by render.js.
export function spawnParticles(G, x, y, color, n, speed = 120, life = 0.4, size = 3) {
  for (let i = 0; i < n; i++) {
    if (G.particles.length > 400) return;
    const a = G.rng.next() * Math.PI * 2, s = speed * (0.4 + G.rng.next() * 0.8);
    G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, life: life * (0.6 + G.rng.next() * 0.7), max: life, color, size: size * (0.7 + G.rng.next() * 0.6), grav: 160 });
  }
}
export function spawnRing(G, x, y, color, maxR = 40) { G.rings.push({ x, y, r: 10, maxR, color, t: 0, dur: 0.25 }); }
export function addFloater(G, x, y, text, color = '#FFFFFF', size = 14) {
  G.floaters.push({ x, y, text, color, size, t: 0, dur: 0.9 });
}
export function shake(G, mag, dur) { G.shake.mag = Math.max(G.shake.mag, mag); G.shake.t = Math.max(G.shake.t, dur); }
export function updateFx(G, dt) {
  for (const p of G.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt; p.life -= dt; }
  G.particles = G.particles.filter(p => p.life > 0);
  for (const r of G.rings) { r.t += dt; r.r = 10 + (r.maxR - 10) * (r.t / r.dur); }
  G.rings = G.rings.filter(r => r.t < r.dur);
  for (const f of G.floaters) { f.y -= 34 * dt; f.t += dt; }
  G.floaters = G.floaters.filter(f => f.t < f.dur);
  if (G.shake.t > 0) G.shake.t -= dt; else G.shake.mag = 0;
}
