// All SFX synthesized with WebAudio (oscillator + noise + gain). No audio files.
// In Node / no-AudioContext environments every call is a silent no-op.
let AC = null, master = null, noiseBuf = null, music = null, musicTimer = null;
export let volume = 0.5;
export function setVolume(v) { volume = v; if (master) master.gain.value = v; }
function ctx() {
  if (AC) return AC;
  try {
    const Ctor = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext));
    if (!Ctor) return null;
    AC = new Ctor();
    master = AC.createGain(); master.gain.value = volume; master.connect(AC.destination);
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); // pre-made 1s white noise (P2-27)
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  } catch { return null; }
  return AC;
}
function tone(freq0, freq1, dur, type, vol, when = 0) {
  const ac = ctx(); if (!ac) return;
  const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq0, t);
  if (freq1 !== freq0) o.frequency.exponentialRampToValueAtTime(Math.max(1, freq1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, filterFreq, type, vol, when = 0, sweepTo) {
  const ac = ctx(); if (!ac) return;
  const t = ac.currentTime + when, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loop = true;
  f.type = type; f.frequency.setValueAtTime(filterFreq, t);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}
export function sfx(name, opt) {
  if (typeof window === 'undefined') return;
  switch (name) {
    case 'swing': noise(0.12, 1200, 'bandpass', 0.3, 0, 300); break;
    case 'shoot': tone(800, 200, 0.08, 'square', 0.25); break;
    case 'throw': tone(300, 600, 0.15, 'sine', 0.2); break;
    case 'explode': noise(0.4, 400, 'lowpass', 0.6); tone(60, 40, 0.5, 'sine', 0.6); break;
    case 'hit': tone(220, 220, 0.06, 'triangle', 0.3); if (opt) tone(440, 440, 0.08, 'triangle', 0.3); break;
    case 'hurt': tone(180, 70, 0.2, 'sawtooth', 0.5); noise(0.1, 800, 'highpass', 0.15); break;
    case 'die': tone(400, 80, 0.3, 'sine', 0.35); noise(0.15, 1200, 'bandpass', 0.2); break;
    case 'coin': tone(880, 880, 0.06, 'sine', 0.3); tone(1320, 1320, 0.08, 'sine', 0.3, 0.06); break;
    case 'potion': tone(500, 900, 0.15, 'sine', 0.3); break;
    case 'weapon': [523, 659, 784].forEach((f, i) => tone(f, f, 0.08, 'sine', 0.35, i * 0.08)); break;
    case 'door': tone(90, 90, 0.3, 'square', 0.4); noise(0.2, 3000, 'highpass', 0.15); break;
    case 'stairs': [400, 300, 200].forEach((f, i) => tone(f, f, 0.1, 'sine', 0.3, i * 0.1)); break;
    case 'chest': [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.07, 'sine', 0.4, i * 0.07)); break;
    case 'boss': tone(50, 50, 1.0, 'sine', 0.7); noise(1.0, 200, 'lowpass', 0.5); break;
    case 'slam': tone(70, 50, 0.3, 'sine', 0.6); noise(0.2, 300, 'lowpass', 0.4); break;
    case 'warn': tone(1200, 1200, 0.15, 'sawtooth', 0.25); break;
    case 'death': tone(300, 60, 1.2, 'sine', 0.5); break;
    case 'victory': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.12, 'sine', 0.4, i * 0.12)); break;
    case 'pickup': tone(660, 990, 0.1, 'sine', 0.25); break;
    case 'heal': tone(520, 780, 0.2, 'sine', 0.25); break;
  }
}
// Ambient drone: 55Hz + 82.5Hz sines, one low note every 8s (4s on floor 3 / boss).
export function startMusic(bossMode) {
  const ac = ctx(); if (!ac || music) return;
  const g = ac.createGain(); g.gain.value = 0.08; g.connect(master);
  const o1 = ac.createOscillator(), o2 = ac.createOscillator();
  o1.type = 'sine'; o1.frequency.value = 55; o2.type = 'sine'; o2.frequency.value = 82.5;
  o1.connect(g); o2.connect(g); o1.start(); o2.start();
  music = { g, o1, o2, bossMode };
  const step = () => {
    if (!music) return;
    const f = 110 + Math.random() * 110;
    tone(f, f, 1.2, 'triangle', 0.05);
    musicTimer = setTimeout(step, (music.bossMode ? 4000 : 8000));
  };
  musicTimer = setTimeout(step, 2000);
}
export function setMusicBoss(b) { if (music) music.bossMode = b; if (musicTimer) { clearTimeout(musicTimer); musicTimer = null; } }
export function stopMusic() { // REVIEW P2-28: actually called on title / game over / victory
  if (musicTimer) { clearTimeout(musicTimer); musicTimer = null; }
  if (music) { try { music.o1.stop(); music.o2.stop(); music.g.disconnect(); } catch { /* already stopped */ } music = null; }
}
