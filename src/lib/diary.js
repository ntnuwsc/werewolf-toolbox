import { get, refresh, set } from './store';
import { campOf, canonRole, handbook, roleInfo } from './handbook';
import { seatsOf } from './game';
import { isoDay } from './shorthand';
import { clean, MAX, unpack } from './merge';
import { isBlank, notesText, readNotes, VAGUE, wolfPit } from './notes';

// 個人戰績。只存在這台裝置。一筆是一局：
// { id, at: 記錄的時間, date: 'YYYY-MM-DD', board, role, camp: 變動陣營最後的陣營, win: true｜false｜null, me: 號碼, first: 首夜出局, sheriff: 當過警長, votes: 放逐票數, hits: 投中狼人數, note: 備註, text: 筆記 }
// mod：最後修改的時間，合併雲端備份時用
// first、sheriff 沒填是 null，不列入計算。戰績最多 2000 局，筆記內容留最近 200 局
const NOTES = 200;
export const hasNotes = (data) => Object.values(data.seats).some((n) => !isBlank(n)) || Object.values(data.free).some(Boolean) || Object.keys(data.votes || {}).length > 0;
export const dateOf = (d) => d.date || isoDay(new Date(d.at)); // 1.4 版的舊資料沒有 date
const order = (a, b) => dateOf(b).localeCompare(dateOf(a)) || b.at - a.at;
const newId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

function store(list) {
  let left = NOTES;
  set({ diary: list.sort(order).slice(0, MAX).map((d) => { if (!d.text) return d; left -= 1; return left >= 0 ? d : { ...d, text: '' }; }) });
}
// 陣營只有變動陣營、手冊沒有的角色、沒寫身分、後來換陣營（傀儡、轉化者等）時需要另外記；手冊沒有的角色沿用上次選的陣營
const tidyCamp = (d) => ({ ...d, camp: needsCamp(d.role) ? d.camp || (!d.role || roleInfo(d.role) ? null : get().diary.find((x) => x.role === d.role && x.camp)?.camp || null) : d.camp && d.camp !== side({ ...d, camp: null }) ? d.camp : null });
export const addGames = (games) => { refresh(); const now = Date.now(); store([...games.map((g, i) => ({ id: newId(), at: now + i, mod: now, ...tidyCamp(g) })), ...get().diary]); };
export const saveGame = (id, patch) => { refresh(); store(get().diary.map((d) => (d.id === id ? tidyCamp({ ...d, ...patch, mod: Date.now() }) : d))); };
export const removeGame = (id) => { refresh(); set({ diary: get().diary.filter((d) => d.id !== id), gone: { ...get().gone, [id]: Date.now() } }); };
// 雲端備份用：要放上去的內容，以及把合併後的結果放回來。筆記只在手機上，不放上去
export const cloudCopy = () => { refresh(); return clean({ games: get().diary.map((d) => ({ ...d, date: dateOf(d) })), gone: get().gone }); };
export function applyCloud({ games, gone, same = {} }) {
  const text = {};
  get().diary.forEach((d) => { if (d.text) text[same[d.id] || d.id] = d.text; });
  set({ gone });
  store(games.map((d) => ({ ...unpack(d), text: text[d.id] || '' })));
}

// 從這一局的筆記先帶入：身分、放逐票數、投給自己標記為狼的人幾次
export function draftFromNotes(g, data) {
  const pit = wolfPit(data, seatsOf(g));
  const cast = data.me ? Object.entries(data.votes || {}).filter(([d]) => d !== 'up').flatMap(([, r]) => Object.values(r)).map((b) => b[data.me]).filter(Boolean) : [];
  return { date: isoDay(), board: g.board || '', role: (data.me && data.seats[data.me]?.role) || '', camp: null, win: null, me: data.me || null, first: null, sheriff: null, votes: cast.length || null, hits: cast.length ? cast.filter((t) => pit.includes(t)).length : null, note: '' };
}
// 把這一局的筆記收起來。沒有筆記也沒有勝敗時不留
// id：掃碼記的局用上帝那一局的編號，才認得出重複
export function keepNotes(draft = null, id = null) {
  const { game: g, diary, mode } = get();
  const data = readNotes(g.id);
  if (mode !== 'player' || (!hasNotes(data) && !draft)) return false;
  const item = { ...tidyCamp(draft || draftFromNotes(g, data)), id: id || g.id, at: Date.now(), mod: Date.now(), text: hasNotes(data) ? notesText(data, g, seatsOf(g)) : '' };
  store([item, ...diary.filter((d) => d.id !== item.id)]);
  return true;
}

/* ---------- 文字 ---------- */
export const RESULT = (w) => (w === true ? '勝' : w === false ? '敗' : '');
// note：把備註也寫進去，複製出去再貼回來時不會不見
export function lineOf(d, year = false, note = false) {
  const [y, m, day] = dateOf(d).split('-').map(Number);
  const when = `${year || y !== new Date().getFullYear() ? `${y}/` : ''}${m}/${day}`;
  return `${[when, d.board, d.role].filter(Boolean).join(' ')}${RESULT(d.win) && `（${RESULT(d.win)}）`}${note && d.note ? ` 備註：${d.note}` : ''}`;
}
export const sameGame = (a, b) => dateOf(a) === dateOf(b) && a.board === b.board && a.role === b.role && a.win === b.win;

/* ---------- 統計：全部由紀錄算出 ---------- */
export const SIDES = { good: '好人', wolf: '狼人', third: '第三方' };
export const needsCamp = (role) => !role || (!VAGUE.some((v) => v[0] === role) && (!roleInfo(role) || roleInfo(role).camp === 'variable'));
export function side(d) {
  const { role } = d;
  if (d.camp) return d.camp;
  if (!role) return null;
  if (VAGUE.some((v) => v[0] === role)) return { 狼: 'wolf', 第三方: 'third' }[role] || 'good';
  if (!roleInfo(role)) return role.includes('狼') ? 'wolf' : null; // 手冊沒有的角色不猜陣營
  const camp = campOf(role);
  return camp === 'variable' ? null : camp === 'wolf' || camp === 'third' ? camp : 'good';
}
const rate = (list) => ({ total: list.length, win: list.filter((d) => d.win).length });
const group = (list, key) => {
  const map = new Map();
  list.forEach((d) => { const k = key(d); if (k) map.set(k, [...(map.get(k) || []), d]); });
  return [...map].map(([name, l]) => ({ name, ...rate(l) })).sort((a, b) => b.total - a.total || b.win / b.total - a.win / a.total);
};
const roleKey = (d) => (d.role ? canonRole(d.role) : '');
export const boardKey = (d) => (d.board ? handbook().boards.find((b) => b.name === d.board || b.aliases.includes(d.board))?.name || d.board : '');

// 篩選條件寫在網址：s 陣營（none 是不知道陣營的）、r 身分、b 版型、t 期間（也可以是某個月，例如 2026-12）、k 搜尋
export const RANGES = { 30: '近 30 天', 90: '近 90 天', y: '今年' };
export const isMonth = (t) => /^\d{4}-\d\d$/.test(t || '');
export const monthName = (t) => { const [y, m] = t.split('-').map(Number); return `${y} 年 ${m} 月`; };
// 搜尋：空格隔開的每個詞都要符合。日期、版型（可以打簡稱）、身分、陣營、勝敗、備註、筆記都找得到
const inOrder = (word, name) => { let i = 0; for (const ch of name) if (ch === word[i]) i += 1; return word.length > 1 && i >= word.length; };
function found(d, words) {
  if (!words.length) return true;
  const [y, m, day] = dateOf(d).split('-').map(Number);
  const all = [lineOf(d, true), boardKey(d), roleKey(d), SIDES[side(d)], d.note, d.text].join(' ').toLowerCase();
  return words.every((w) => (/^(\d{4}\/)?\d{1,2}\/\d{1,2}$/.test(w) ? [`${m}/${day}`, `${y}/${m}/${day}`].includes(w.replace(/(^|\/)0/g, '$1')) : all.includes(w) || get().short[w] === d.board || inOrder(w, boardKey(d))));
}
export function filterDiary(diary, q) {
  const words = (q.k || '').toLowerCase().split(/\s+/).filter(Boolean);
  const from = q.t === 'y' ? `${new Date().getFullYear()}-01-01` : RANGES[q.t] ? isoDay(new Date(Date.now() - Number(q.t) * 864e5)) : '';
  return diary.filter((d) => dateOf(d) >= from && (!isMonth(q.t) || dateOf(d).startsWith(q.t)) && found(d, words) && (!q.s || (q.s === 'none' ? !side(d) && typeof d.win === 'boolean' : side(d) === q.s)) && (!q.r || roleKey(d) === q.r) && (!q.b || boardKey(d) === q.b));
}
export function diaryStats(list) {
  const done = list.filter((d) => typeof d.win === 'boolean').sort(order); // 新的在前
  let streak = 0;
  while (streak < done.length && done[streak].win === done[0].win) streak += 1;
  let best = 0; let run = 0;
  done.forEach((d) => { run = d.win ? run + 1 : 0; best = Math.max(best, run); });
  const known = list.filter((d) => typeof d.first === 'boolean');
  const voted = list.filter((d) => side(d) === 'good' && d.votes > 0);
  return {
    all: rate(done), sides: Object.keys(SIDES).map((k) => ({ key: k, name: SIDES[k], ...rate(done.filter((d) => side(d) === k)) })).filter((x) => x.total),
    lost: done.filter((d) => !side(d)).length,
    recent: done.slice(0, 10), streak: done.length ? { n: streak, win: done[0].win } : null, best,
    roles: group(done, roleKey), boards: group(done, boardKey), months: group(done, (d) => dateOf(d).slice(0, 7)).sort((a, b) => b.name.localeCompare(a.name)),
    first: { total: known.length, win: known.filter((d) => d.first).length },
    sheriff: rate(done.filter((d) => d.sheriff)),
    votes: { total: voted.reduce((s, d) => s + d.votes, 0), win: voted.reduce((s, d) => s + (d.hits || 0), 0) }
  };
}
export const percent = (r) => (r.total ? `${Math.round((r.win / r.total) * 100)}%` : '—');
