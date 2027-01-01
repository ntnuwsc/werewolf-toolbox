// LINE、IG 裡面的瀏覽器和 Chrome、Safari 各存各的資料，換過去會看不到原本的戰績。
// 做法：把戰績放在網址 # 後面帶過去（# 後面的內容不會傳給網站主機）
const LIMIT = 8000;
const bit = (v) => (v === true ? 1 : v === false ? 0 : '');
const yes = (v) => (v === '1' ? true : v === '0' ? false : null);
// 文字和網址能用的代碼互換
export const pack64 = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const open64 = (code) => new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
const safe = (v) => String(v ?? '').replace(/[\t\n]/g, ' ');

// line｜other｜''（一般瀏覽器）
export const inApp = () => { const ua = navigator.userAgent; return /\bLine\//i.test(ua) ? 'line' : /FBAN|FBAV|Instagram|; wv\)/i.test(ua) ? 'other' : ''; };
export function encode(list) {
  const text = list.map((d) => [d.date, d.board, d.role, bit(d.win), d.camp, d.me, bit(d.first), bit(d.sheriff), d.votes, d.hits, d.note].map(safe).join('\t').trimEnd()).join('\n');
  const code = pack64(text);
  return code.length > LIMIT ? null : code;
}
export function decode(code) {
  try {
    const text = open64(code);
    return text.split('\n').map((l) => l.split('\t')).filter(([date]) => /^\d{4}-\d\d-\d\d$/.test(date)).slice(0, 500)
      .map(([date, board = '', role = '', win, camp, me, first, sheriff, votes, hits, note = '']) => ({ date, board, role, win: yes(win), camp: ['good', 'wolf', 'third'].includes(camp) ? camp : null, me: Number(me) || null, first: yes(first), sheriff: yes(sheriff), votes: Number(votes) || null, hits: hits ? Number(hits) || 0 : null, note: note.slice(0, 100) }));
  } catch { return []; }
}
// 用外部瀏覽器打開戰績頁。LINE 看到 openExternalBrowser=1 就會改用手機的瀏覽器
export function outside(list) {
  const url = new URL(window.location.href);
  url.searchParams.set('openExternalBrowser', '1');
  const code = list.length ? encode(list) : '';
  url.hash = code ? `diary?take=${code}` : 'diary';
  return { href: url.href, carried: code ? list.length : 0 };
}
