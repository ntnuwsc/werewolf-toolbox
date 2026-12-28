import { get, set } from './store';
import { campOf } from './handbook';
import { seatsOf } from './game';
import { isBlank, notesText, readNotes, VAGUE } from './notes';

// 過往筆記和個人戰績。只存在這台裝置，最多 200 局
export const hasNotes = (data) => Object.values(data.seats).some((n) => !isBlank(n)) || Object.values(data.free).some(Boolean) || Object.keys(data.votes || {}).length > 0;

// 把這一局的筆記收起來。win：true｜false｜null（不記輸贏）
export function keepNotes(win = null) {
  const { game: g, diary, mode } = get();
  const data = readNotes(g.id);
  if (mode !== 'player' || (!hasNotes(data) && win === null)) return false;
  const role = data.me ? data.seats[data.me]?.role || '' : '';
  const item = { id: g.id, at: Date.now(), board: g.board || '', seats: g.seats, me: data.me || null, role, win, text: notesText(data, g, seatsOf(g)) };
  set({ diary: [item, ...diary.filter((d) => d.id !== g.id)].slice(0, 200) });
  return true;
}

const VAGUE_CAMP = { 狼: 'wolf', 第三方: 'third' };
function side(role) {
  if (!role) return null;
  if (VAGUE.some((v) => v[0] === role)) return VAGUE_CAMP[role] || 'good';
  const camp = campOf(role);
  return camp === 'variable' ? null : camp === 'wolf' || camp === 'third' ? camp : 'good';
}
// 只算有記輸贏的局
export function diaryStats(diary) {
  const done = diary.filter((d) => d.win !== null);
  const rate = (list) => ({ total: list.length, win: list.filter((d) => d.win).length });
  return [['全部', rate(done)], ['好人', rate(done.filter((d) => side(d.role) === 'good'))], ['狼人', rate(done.filter((d) => side(d.role) === 'wolf'))], ['第三方', rate(done.filter((d) => side(d.role) === 'third'))]].filter(([, r], i) => i === 0 || r.total);
}
