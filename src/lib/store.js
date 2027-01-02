import { useSyncExternalStore } from 'react';
import { changed, load, onReturn, save } from './storage';
import { PREFIX } from './env';

// 整個工具箱只有這一份狀態。四個工具都讀這裡，所以改一處，其他地方會一起更新
// game：這一局；timer：計時器；wheels、boardWheel：轉盤；history：這台裝置的過往復盤；sheet：試算表設定；prefs：個人設定
const KEY = (k) => `${PREFIX}${k}`;
export const TIMER_PREFS = { slots: [30, 60, 90, 120, 150], warn: 5 };

export function blankGame(patch = {}) {
  return {
    id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    seats: 12, board: null, names: {}, host: '', winRule: 'edge', sheriff: true,
    phase: 'setup', // setup｜night｜day｜over
    day: 0, seq: 0, startedAt: null,
    roles: {}, camps: {}, out: {}, revealed: {}, // out[座位] = { day, phase, cause }
    run: {}, // 上警：up｜quit。筆記、轉盤、警長競選共用
    sheriffSeat: null, chiefs: [], sheriffDone: false, badgeLost: false, pending: null,
    night: {}, vote: {}, election: {}, tied: [], guns: [], dayClosed: false,
    used: { antidote: false, poison: false, lastGuarded: null, lastDreamed: null, swapped: {}, last: {}, once: {}, idols: {}, learned: {}, charmed: null, cursed: null, silenced: null },
    log: [], votes: [], result: null,
    queue: [], at: 0, speech: {}, extra: [], // chiefs：當過警長的號碼。 extra：加時紀錄 [{ day, seat }]
    ...patch
  };
}

const saved = (k, fallback, ok) => { const v = load(KEY(k)); return v && ok(v) ? { ...fallback, ...v } : fallback; };
const READ = {
  game: () => saved('game', blankGame(), (v) => v.id && v.seats && v.used),
  undo: () => { const u = load(KEY('undo')); return Array.isArray(u) ? u : []; },
  timer: () => saved('timer', { length: 90, left: 90000, endAt: null, since: null }, (v) => v.length > 0),
  prefs: () => saved('prefs', { ...TIMER_PREFS, dim: true, wheel: 'alive', recap: 'text', ambience: { kind: 'rain', volume: 0.5, auto: false } }, (v) => Array.isArray(v.slots)),
  // 自訂轉盤（可以有好幾個）和版型轉盤的抽選範圍
  wheels: () => saved('wheels', { list: [{ id: 'w1', name: '自訂轉盤', items: [] }], now: 'w1' }, (v) => Array.isArray(v.list) && v.list.length > 0),
  boardWheel: () => saved('boardWheel', { mode: 'cat', cats: [], own: [], skip: [] }, (v) => Array.isArray(v.cats)),
  history: () => { const h = load(KEY('history')); return Array.isArray(h) ? h : []; },
  diary: () => { const d = load(KEY('diary')); return Array.isArray(d) ? d : []; }, // 玩家的過往筆記和戰績
  gone: () => { const m = load(KEY('gone')); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; }, // 刪除過的戰績編號和時間，合併雲端時才不會跑回來
  cloud: () => saved('cloud', { on: false, uid: null, mail: '', rev: 0, at: null }, (v) => typeof v.on === 'boolean'), // 戰績的雲端備份，見 cloud.js
  short: () => { const m = load(KEY('short')); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; }, // 記住使用者選過的版型簡稱
  sheet: () => saved('sheet', { url: '', auto: true, roster: [], voids: [] }, (v) => typeof v.url === 'string'),
  // 玩家或上帝。兩邊各有自己的一局，切換時把另一邊的收在 parked
  mode: () => ['player', 'judge'].includes(load(KEY('mode'))) ? load(KEY('mode')) : null,
  parked: () => saved('parked', { player: null, judge: null }, (v) => typeof v === 'object'),
  theme: () => ['light', 'gray', 'dark'].includes(load(KEY('theme'))) ? load(KEY('theme')) : (window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
};
let state = Object.fromEntries(Object.entries(READ).map(([k, read]) => [k, read()]));

// 第一次打開就先存下這一局的編號。筆記靠編號對應，沒存的話重新整理後會找不到
save(KEY('game'), state.game);

const listeners = new Set();
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const get = () => state;
export function set(patch) {
  state = { ...state, ...patch };
  Object.keys(patch).forEach((k) => save(KEY(k), state[k]));
  listeners.forEach((fn) => fn());
}
// 同一支手機可能開了兩個分頁。回到這個分頁、要改戰績之前，先換成最新的，才不會把另一個分頁記的蓋掉
export function refresh() {
  const keys = Object.keys(READ).filter((k) => changed(KEY(k)));
  if (!keys.length) return;
  state = { ...state, ...Object.fromEntries(keys.map((k) => [k, READ[k]()])) };
  listeners.forEach((fn) => fn());
}
onReturn(refresh);
export const useStore = (key) => useSyncExternalStore(subscribe, () => state[key]);

// 修改這一局。label 有值時可以用「復原」退回
export function edit(fn, label = null) {
  const before = state.game;
  const game = structuredClone(before);
  fn(game);
  const patch = { game };
  if (label) patch.undo = [...state.undo, { label, game: before }].slice(-15);
  set(patch);
}
export function undo() {
  const last = state.undo.at(-1);
  if (!last) return null;
  // 發言順序、發言時間、名字不跟著退回
  const { queue, at, speech, extra, names } = state.game;
  set({ game: { ...last.game, queue, at, speech, extra, names }, undo: state.undo.slice(0, -1) });
  return last.label;
}

/* ---------- 短訊息 ---------- */
let toast = null;
let timer;
const toastFns = new Set();
export const useToast = () => useSyncExternalStore((fn) => { toastFns.add(fn); return () => toastFns.delete(fn); }, () => toast);
export function say(text) {
  toast = text;
  toastFns.forEach((fn) => fn());
  clearTimeout(timer);
  timer = setTimeout(() => { toast = null; toastFns.forEach((fn) => fn()); }, 3200);
}

/* ---------- 確認視窗 ---------- */
let question = null;
const askFns = new Set();
const setQuestion = (q) => { question = q; askFns.forEach((fn) => fn()); };
export const useQuestion = () => useSyncExternalStore((fn) => { askFns.add(fn); return () => askFns.delete(fn); }, () => question);
// 用法：if (await ask('確定嗎？')) …
export const ask = (text) => new Promise((ok) => setQuestion({ text, answer: (v) => { setQuestion(null); ok(v); } }));
