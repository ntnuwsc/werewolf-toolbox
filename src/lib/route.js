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
const subscribe = (fn) => {
  const on = () => { now = parse(); window.scrollTo(0, 0); fn(); };
  window.addEventListener('hashchange', on);
  return () => window.removeEventListener('hashchange', on);
};
export const useRoute = () => useSyncExternalStore(subscribe, () => now);
export const go = (tab, sub = '', query = '') => { window.location.hash = `${tab}${sub ? `/${encodeURIComponent(sub)}` : ''}${query ? `?${query}` : ''}`; };
