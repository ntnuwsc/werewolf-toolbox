import { useSyncExternalStore } from 'react';

// 目前的畫面寫在網址，例如 #notes/day。上一頁、重新整理、複製網址都會回到同一個畫面
export const TABS = ['timer', 'wheel', 'notes', 'record'];
const parse = () => {
  const [tab, sub = ''] = window.location.hash.slice(1).split('?')[0].split('/');
  return { tab: TABS.includes(tab) ? tab : 'timer', sub: decodeURIComponent(sub) };
};
let now = parse();
const subscribe = (fn) => {
  const on = () => { now = parse(); window.scrollTo(0, 0); fn(); };
  window.addEventListener('hashchange', on);
  return () => window.removeEventListener('hashchange', on);
};
export const useRoute = () => useSyncExternalStore(subscribe, () => now);
export const go = (tab, sub = '') => { window.location.hash = sub ? `${tab}/${encodeURIComponent(sub)}` : tab; };
