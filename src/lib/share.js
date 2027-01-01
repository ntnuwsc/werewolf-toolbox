import { campAt, seatsOf } from './game';
import { voteStats } from './report';
import { open64, pack64 } from './carry';
import { isoDay } from './shorthand';

// 上帝結束一局後，把這一局放在網址裡做成 QR code；玩家掃了選自己的號碼，就記進自己的戰績。
// 資料全部在網址 # 後面，不會傳給任何伺服器。只有號碼和身分，不含名字
const SIDE = { good: 'g', god: 'g', villager: 'g', wolf: 'w', third: 't' };
const OPEN = { g: 'good', w: 'wolf', t: 'third' };
const WIN = { good: 'g', wolves: 'w', third: 't' };
const safe = (v) => String(v || '').replace(/[\t\n,]/g, ' ');
const num = (n) => Math.min(35, n || 0).toString(36);

export function encodeGame(g) {
  const seats = seatsOf(g);
  const names = [...new Set(seats.map((s) => safe(g.roles[s])))];
  const votes = voteStats(g);
  const chiefs = [...new Set([...(g.chiefs || []), g.sheriffSeat].filter(Boolean))];
  return pack64([1, g.id, isoDay(new Date(g.startedAt || Date.now())), safe(g.board), WIN[g.result.winner], names.join(','),
    seats.map((s) => num(names.indexOf(safe(g.roles[s])))).join(''),
    seats.map((s) => SIDE[campAt(g, s)] || '-').join(''),
    seats.map((s) => (g.out[s]?.day === 1 && g.out[s].phase === 'night' ? 1 : 0)).join(''),
    seats.map((s) => (chiefs.includes(s) ? 1 : 0)).join(''),
    seats.map((s) => num(votes[s]?.total)).join(''), seats.map((s) => num(votes[s]?.wolf)).join('')].join('\t'));
}
// 讀不懂就回傳 null
export function decodeGame(code) {
  try {
    const [v, id, date, board, win, names, roles, sides, first, chief, votes, hits] = open64(code).split('\t');
    const list = names.split(',').map((n) => n.slice(0, 20));
    if (v !== '1' || !/^t[a-z0-9]{6,30}$/.test(id) || !/^\d{4}-\d\d-\d\d$/.test(date) || !OPEN[win] || !(roles.length >= 2 && roles.length <= 30) || sides.length !== roles.length) return null;
    const at = (text, i) => parseInt(text?.[i], 36) || 0;
    return { id, date, board: board.slice(0, 40), winner: OPEN[win], seats: [...roles].map((r, i) => ({ me: i + 1, role: list[parseInt(r, 36)] || '', camp: OPEN[sides[i]] || null, first: first?.[i] === '1', sheriff: chief?.[i] === '1', votes: at(votes, i) || null, hits: at(votes, i) ? at(hits, i) : null })) };
  } catch { return null; }
}
export const gameLink = (code) => `${window.location.origin}${window.location.pathname}#diary?join=${code}`;
