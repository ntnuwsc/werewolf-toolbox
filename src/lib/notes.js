import { load, save } from './storage';
import { CAMP, campOf } from './handbook';

// 私人筆記的資料。只存在這台裝置，不會送到伺服器
// { board: undefined｜null｜版型名稱, last: 最多看到第幾天, tags: 自訂標記, seats: { 號碼: { role, claim, tags, run, text: { up, d1, d2… } } }, free: { up, d1… }, votes }
const STORE = 'toolbox_notes';
export const EMPTY = { last: 1, tags: [], seats: {}, free: {} };
export const readNotes = (key) => { const n = load(STORE); return n?.key === key && n.data?.seats ? { ...EMPTY, ...n.data } : EMPTY; };
export const writeNotes = (key, data) => save(STORE, { key, data });

// 還不確定是哪個角色時用的模糊身分
export const VAGUE = [['好人', 'var(--ok)'], ['神', CAMP.god.color], ['民', CAMP.villager.color], ['狼', CAMP.wolf.color], ['第三方', CAMP.third.color]];
export const roleColor = (role, custom) => VAGUE.find((v) => v[0] === role)?.[1] || CAMP[campOf(role, custom)].color;
// 標記名稱照社團手冊的術語表
export const TAGS = ['金水', '銀水', '銅水', '查殺', '悍跳', '衝鋒', '倒鉤', '焦點位'];
export const RUN = { up: '上警', quit: '退水' };

export const daysOf = (last) => ['up', ...Array.from({ length: last }, (_, i) => `d${i + 1}`)];
export const dayLabel = (d) => (d === 'up' ? '警上' : `第 ${d.slice(1)} 天`);
export const isBlank = (x) => !x || !(x.role || x.claim || x.run || x.tags?.length || Object.values(x.text || {}).some(Boolean));

/* ---------- 票型 ---------- */
// 筆記自己記的票：data.votes[天][輪] = { 投票的人: 被投的人 }。復盤記錄進行中就直接用那邊的票，不重複記
export const roundsOf = (day) => (day === 'up' ? [['main', '警長投票'], ['pk', '警長 PK']] : [['main', '放逐投票'], ['pk', '放逐 PK']]);
export function voteRounds(data, g) {
  if (g.phase !== 'setup') return g.votes.map((v) => ({
    day: v.type === 'sheriff' ? 'up' : `d${v.day}`, label: v.type === 'sheriff' ? (v.isPk ? '警長 PK' : '警長投票') : `第 ${v.day} 天${v.isPk ? ' PK' : ''}`,
    ballots: Object.fromEntries(v.records.flatMap((r) => r.voters.map((x) => [x.seat, r.target])))
  }));
  return daysOf(data.last).flatMap((day) => roundsOf(day).map(([k, name]) => ({
    day, label: day === 'up' ? name : `${dayLabel(day)}${k === 'pk' ? ' PK' : ''}`, ballots: data.votes?.[day]?.[k] || {}
  }))).filter((r) => Object.keys(r.ballots).length);
}
// 某個人和其他人投給同一個對象的次數，多的排前面。shared 是兩人都有投票的輪數
export function sameVotes(rounds, seat, seats) {
  return seats.filter((s) => s !== seat).map((s) => {
    const both = rounds.filter((r) => r.ballots[seat] && r.ballots[s]);
    return { seat: s, same: both.filter((r) => r.ballots[s] === r.ballots[seat]).length, shared: both.length };
  }).filter((x) => x.same > 0).sort((a, b) => b.same - a.same || a.shared - b.shared || a.seat - b.seat);
}
