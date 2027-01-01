import { useSyncExternalStore } from 'react';

// localStorage 在無痕模式等情況會失敗，一律包起來，失敗就用預設值
const seen = {}; // 每個項目上次讀到或寫進去的原文，用來分辨是不是別的分頁改過
const failed = new Set(); // 存不進去的項目
const listeners = new Set();
const mark = (key, bad) => { if (failed.has(key) === bad) return; if (bad) failed.add(key); else failed.delete(key); listeners.forEach((fn) => fn()); };
export const load = (key, fallback = null) => {
  try {
    const v = localStorage.getItem(key);
    seen[key] = v;
    return v === null ? fallback : JSON.parse(v);
  } catch { return fallback; }
};
export const save = (key, value) => {
  const text = JSON.stringify(value);
  try { localStorage.setItem(key, text); seen[key] = text; mark(key, false); } catch { mark(key, true); }
};
export const drop = (key) => { try { localStorage.removeItem(key); } catch { /* 同上 */ } };
// 別的分頁改過這個項目。存不進去的時候，畫面上的才是最新的，不算
export const changed = (key) => { try { const v = localStorage.getItem(key); return v !== null && v !== seen[key] && !failed.has(key); } catch { return false; } };
// 有東西存不進去：畫面上要提醒
export const useUnsaved = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => failed.size > 0);
// 回到這個分頁時執行
export function onReturn(fn) {
  const back = () => { if (document.visibilityState !== 'hidden') fn(); };
  window.addEventListener('focus', back); window.addEventListener('pageshow', back); document.addEventListener('visibilitychange', back);
  return () => { window.removeEventListener('focus', back); window.removeEventListener('pageshow', back); document.removeEventListener('visibilitychange', back); };
}
