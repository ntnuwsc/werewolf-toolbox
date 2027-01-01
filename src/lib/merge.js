// 兩支手機的戰績合併。只處理資料，不碰畫面和網路，方便單獨測試
// 一份資料：{ games: [...], gone: { 編號: 刪除的時間 } }。同一局以最後修改的為準；刪除比修改晚就刪掉
export const MAX = 2000;
const GONE = 1000;
const FIELDS = ['id', 'at', 'mod', 'date', 'board', 'role', 'camp', 'win', 'me', 'first', 'sheriff', 'votes', 'hits', 'note'];
const NOTE = 100;
const BLANK = { board: '', role: '', camp: null, win: null, me: null, first: null, sheriff: null, votes: null, hits: null, note: '' };
const empty = (v) => v === null || v === undefined || v === '';
const when = (d) => d.mod || d.at || 0;
// 私人筆記（text）可能寫到其他人，不放上雲端；備註（note）是這一局的一句話，會放
export const pack = (d) => Object.fromEntries(FIELDS.filter((k) => !empty(d[k])).map((k) => [k, k === 'note' ? d[k].slice(0, NOTE) : d[k]]));
export const unpack = (d) => ({ ...BLANK, ...d });
const key = (d) => [d.date, d.board || '', d.role || '', d.win ?? ''].join('|');

export const clean = ({ games = [], gone = {} } = {}) => {
  const dead = Object.entries(gone).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, GONE).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const map = Object.fromEntries(dead);
  const list = games.filter((d) => d && d.id && !(map[d.id] >= when(d))).map(pack);
  list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || 0) - (a.at || 0) || (a.id < b.id ? -1 : 1));
  return { games: list.slice(0, MAX), gone: map };
};
// twins：第一次連上雲端時用。同一局可能在兩支手機各記過一次（例如用「複製文字」搬過），編號不同但內容一樣，只留雲端那筆
export function merge(cloud, local, twins = false) {
  const gone = { ...cloud.gone };
  Object.entries(local.gone || {}).forEach(([id, t]) => { gone[id] = Math.max(gone[id] || 0, t); });
  const games = new Map((cloud.games || []).map((d) => [d.id, d]));
  const same = {}; // 本機編號 → 雲端編號
  const mine = new Set((local.games || []).map((d) => d.id));
  const spare = twins ? (cloud.games || []).filter((d) => !mine.has(d.id)) : [];
  (local.games || []).forEach((d) => {
    const old = games.get(d.id);
    if (old) { if (when(d) > when(old)) games.set(d.id, d); return; }
    const i = spare.findIndex((x) => key(x) === key(d));
    if (i < 0) { games.set(d.id, d); return; }
    const [twin] = spare.splice(i, 1);
    same[d.id] = twin.id;
    const extra = Object.entries(pack(d)).filter(([k]) => empty(twin[k]) && k !== 'mod');
    if (extra.length) games.set(twin.id, { ...twin, ...Object.fromEntries(extra), mod: Math.max(when(twin), when(d)) + 1 });
  });
  return { ...clean({ games: [...games.values()], gone }), same };
}
export const textOf = ({ games, gone }) => JSON.stringify({ v: 1, games, gone });
