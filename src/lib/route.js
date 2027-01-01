import { useSyncExternalStore } from 'react';

// 目前的畫面寫在網址，例如 #notes/day。上一頁、重新整理、複製網址都會回到同一個畫面
export const TABS = ['timer', 'wheel', 'notes', 'diary', 'record'];
const parse = () => {
  const [path, query = ''] = window.location.hash.slice(1).split('?');
  let [tab, sub = ''] = path.split('/');
  // 1.4 版的戰績放在筆記裡（#notes/diary、#notes/編號），舊網址照樣能開
  if (tab === 'notes' && sub) { sub = sub.startsWith('t') ? sub : ''; if (sub || path === 'notes/diary') tab = 'diary'; }
  return { tab: TABS.includes(tab) ? tab : 'timer', sub: decodeURIComponent(sub), query };
};
let now = parse();
const fns = new Set();
window.addEventListener('hashchange', () => { now = parse(); window.scrollTo(0, 0); fns.forEach((fn) => fn()); });
const subscribe = (fn) => { fns.add(fn); return () => fns.delete(fn); };
export const useRoute = () => useSyncExternalStore(subscribe, () => now);
const path = (tab, sub, query) => `${tab}${sub ? `/${encodeURIComponent(sub)}` : ''}${query ? `?${query}` : ''}`;
export const go = (tab, sub = '', query = '') => { window.location.hash = path(tab, sub, query); };
// 一邊打字一邊搜尋時用：網址跟著變，但不會多出很多「上一頁」，畫面也不會跳到最上面
export const swap = (tab, sub = '', query = '') => { window.history.replaceState(null, '', `#${path(tab, sub, query)}`); now = parse(); fns.forEach((fn) => fn()); };
