import { useEffect, useState } from 'react';
import { edit, get, set, useStore } from './store';
import { isAlive } from './game';
import { playSound, vibrate } from './sound';

// 計時用「結束時間」計算，切換分頁或手機鎖定後回來，秒數仍然正確
export const msLeft = (t) => (t.endAt ? Math.max(0, t.endAt - Date.now()) : t.left);
export const speakerOf = (g) => g.queue[g.at] ?? null;

// 把目前這段時間算進發言者的總時間
function bank() {
  const { timer, game } = get();
  const who = speakerOf(game);
  if (!timer.endAt || !timer.since || !who) return;
  const sec = Math.round((Math.min(Date.now(), timer.endAt) - timer.since) / 1000);
  if (sec > 0) edit((g) => { g.speech[who] = (g.speech[who] || 0) + sec; });
}
const put = (patch) => set({ timer: { ...get().timer, ...patch } });
const run = (ms) => { bank(); put({ endAt: Date.now() + ms, since: Date.now() }); };

export const startTimer = () => { const t = get().timer; run(msLeft(t) || t.length * 1000); };
export const pauseTimer = () => { bank(); put({ left: msLeft(get().timer), endAt: null, since: null }); };
export const resetTimer = () => { bank(); put({ left: get().timer.length * 1000, endAt: null, since: null }); };
export const addTime = (sec) => {
  const t = get().timer;
  const who = speakerOf(get().game);
  if (who) edit((g) => { g.added = { ...g.added, [who]: (g.added?.[who] || 0) + 1 }; });
  if (t.endAt && msLeft(t) > 0) put({ endAt: t.endAt + sec * 1000 }); else if (t.endAt) run(sec * 1000); else put({ left: t.left + sec * 1000 }); };
export const chooseLength = (sec) => { bank(); put({ length: sec, left: sec * 1000, endAt: null, since: null }); };

/* ---------- 發言順序 ---------- */
export function buildQueue(seats, start, dir) {
  const order = [...seats].sort((a, b) => (dir === 'cw' ? a - b : b - a));
  const i = order.findIndex((s) => (dir === 'cw' ? s >= start : s <= start));
  return i <= 0 ? order : [...order.slice(i), ...order.slice(0, i)];
}
export const setQueue = (queue) => { resetTimer(); edit((g) => { g.queue = queue; g.at = 0; }); };
export function moveSpeaker(step) {
  bank();
  edit((g) => {
    let i = g.at + step;
    while (i >= 0 && i < g.queue.length && !isAlive(g, g.queue[i])) i += step;
    g.at = Math.max(0, Math.min(g.queue.length, i));
  });
  const t = get().timer;
  put(speakerOf(get().game) ? { endAt: Date.now() + t.length * 1000, since: Date.now() } : { left: t.length * 1000, endAt: null, since: null });
}
export const jumpSpeaker = (i) => { bank(); edit((g) => { g.at = i; }); const t = get().timer; put({ left: t.length * 1000, endAt: null, since: null }); };

export function useSeconds() {
  const t = useStore('timer');
  const [, tick] = useState(0);
  useEffect(() => {
    if (!t.endAt) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(id);
  }, [t.endAt]);
  return Math.ceil(msLeft(t) / 1000);
}

// 提示音只掛一次，切到其他工具時也會響；計時中讓螢幕保持開啟
export function useTimerSound() {
  const t = useStore('timer');
  const { warn } = useStore('prefs');
  useEffect(() => {
    if (!t.endAt) return undefined;
    let last = Math.ceil(msLeft(t) / 1000);
    let lock = null;
    let dead = false;
    navigator.wakeLock?.request('screen').then((l) => { if (dead) l.release(); else lock = l; }).catch(() => {});
    const id = setInterval(() => {
      const s = Math.ceil((t.endAt - Date.now()) / 1000);
      if (s >= last) return;
      const from = last;
      last = s;
      if (s < -2) return; // 從背景回來時早就結束了，不補響
      if (from > 30 && s <= 30 && s > 27 && warn < 30) playSound(320, 'sine', 0.25);
      if (s > 0 && s <= warn) playSound(650, 'triangle', 0.08);
      if (from > 0 && s <= 0) { playSound(880, 'sawtooth', 0.5); vibrate([200, 100, 200]); }
    }, 100);
    return () => { dead = true; clearInterval(id); lock?.release().catch(() => {}); };
  }, [t.endAt, warn]); // eslint-disable-line react-hooks/exhaustive-deps
}
