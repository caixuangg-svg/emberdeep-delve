// Boot + main loop. ?seed=N fixes the dungeon. ?shot=title|combat|boss|victory stages
// that scene, paints it twice and sets window.__shotReady for screenshots.
import { createGame, startRun, toTitle, stepGame } from './game.js';
import { createInput } from './input.js';
import { drawGame, getButtons } from './render.js';
import { stageShot } from './shots.js';
import { setVolume, startMusic } from './audio.js';
import { buyShopItem } from './items.js';

const STEP = 1 / 60, MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const G = createGame(seed);
G.mouse = { x: 640, y: 360 };
window.__game = G;

function announce(m) { status.textContent = m; }
function emptyActions() {
  return { up: false, down: false, left: false, right: false, sprint: false, attack: false, mx: 640, my: 360 };
}
// Clear edge + held keys the frame the screen changes, so a key never leaks into the
// next screen (REVIEW P1-2: E closing the shop re-opened it the same frame).
function clearActions(a) {
  for (const k of Object.keys(a)) if (typeof a[k] === 'boolean') a[k] = false;
  a.mx = 640; a.my = 360;
}
function cycleVolume() {
  const steps = [0, 0.25, 0.5, 0.75, 1];
  const i = steps.findIndex(v => Math.abs(v - G.volume) < 0.01);
  G.volume = steps[(i + 1) % steps.length];
  setVolume(G.volume);
}
function handleClick(a) {
  if (!a.clickP) return false;
  for (const b of getButtons()) {
    if (a.clickX >= b.x && a.clickX <= b.x + b.w && a.clickY >= b.y && a.clickY <= b.y + b.h) {
      switch (b.id) {
        case 'start': startRun(G); announce('Playing.'); break;
        case 'howto': case 'howto2': G.showHowto = true; break;
        case 'closeHowto': G.showHowto = false; break;
        case 'volume': cycleVolume(); break;
        case 'resume': G.screen = 'play'; break;
        case 'restart': startRun(G); break;
        case 'totitle': toTitle(G); break;
        case 'closeShop': G.screen = 'play'; break;
        default:
          if (b.id.startsWith('buy')) buyShopItem(G, Number(b.id.slice(3)));
      }
      return true;
    }
  }
  return false;
}

function runShot(name) {
  stageShot(name, G);
  let painted = 0;
  const idle = emptyActions();
  function paint() {
    if (G.screen === 'play') { for (let i = 0; i < 20; i++) stepGame(G, { ...idle, mx: 640, my: 360 }, STEP); }
    // keep the staged framing: the camera snaps to the player during the steps,
    // which pushes the boss off-frame — re-centre on the boss for the shot
    if (G.boss && G.boss.active) {
      G.cam.x = Math.max(0, Math.min(G.boss.x - 640, G.level.tw * 40 - 1280));
      G.cam.y = Math.max(0, Math.min(G.boss.y - 360, G.level.th * 40 - 720));
    }
    drawGame(ctx, G);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0, last = performance.now();
  announce('Emberdeep Delve. Press Enter or click to start.');
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const a = input.takeActions();
    G.mouse.x = a.mx; G.mouse.y = a.my;
    if (handleClick(a)) clearActions(a); // handled click must not also confirm/start
    // wheel cycles weapon / item selection
    if (a.wheel) {
      const p = G.player;
      p.sel = (p.sel + (a.wheel > 0 ? 1 : 2)) % 3;
    }
    let guard = 0;
    while (accumulator >= STEP && guard++ < 8) {
      const before = G.screen;
      stepGame(G, a, STEP);
      accumulator -= STEP;
      if (G.screen !== before) clearActions(a);
    }
    if (accumulator >= STEP) accumulator = 0;
    drawGame(ctx, G);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && G.screen === 'play') G.screen = 'pause';
  });
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
