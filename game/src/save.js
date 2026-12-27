// Best score / time in localStorage (guarded: private windows, Node).
import { BEST_KEY } from './config.js';
export function readBest() {
  try {
    const raw = (typeof window !== 'undefined' ? window.localStorage.getItem(BEST_KEY) : null);
    if (!raw) return { score: 0, time: null };
    const j = JSON.parse(raw);
    return { score: j.score || 0, time: j.time ?? null };
  } catch { return { score: 0, time: null }; }
}
export function saveBest(score, time) {
  try {
    const cur = readBest();
    const next = { score: Math.max(cur.score, score), time: time === null ? cur.time : (cur.time === null ? time : Math.min(cur.time, time)) };
    if (typeof window !== 'undefined') window.localStorage.setItem(BEST_KEY, JSON.stringify(next));
  } catch { /* storage unavailable: best lasts this visit only */ }
}
