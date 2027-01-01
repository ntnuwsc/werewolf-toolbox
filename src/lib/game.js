import { boardRoles, campOf, canonRole, handbook, slotCamp } from './handbook';
import { blankGame, edit, get, set } from './store';

export const seatsOf = (g) => Array.from({ length: g.seats }, (_, i) => i + 1);
export const isAlive = (g, s) => !g.out[s];
export const aliveOf = (g) => seatsOf(g).filter((s) => isAlive(g, s));
export const upOf = (g) => seatsOf(g).filter((s) => g.run[s] === 'up');
export const recording = (g) => g.phase !== 'setup';
export const boardOf = (g) => handbook().boards.find((b) => b.name === g.board) || null;
export const seatName = (g, s) => (g.names[s] ? `${s} 號 ${g.names[s]}` : `${s} 號`);
export const list = (seats) => seats.map((s) => `${s} 號`).join('、');
// 混血兒跟著榜樣算陣營；法官手動指定的優先
export function campAt(g, s) {
  if (g.camps[s]) return g.camps[s];
  const role = canonRole(g.roles[s]);
  const idol = role === '混血兒' && g.used.idols['混血兒'];
  return idol && g.roles[idol] ? campOf(g.roles[idol]) : g.roles[s] ? campOf(g.roles[s]) : null;
}
export const missingRoles = (g) => seatsOf(g).filter((s) => !g.roles[s]);

/* ---------- 紀錄 ---------- */
const note = (g, text) => { g.log.push({ n: ++g.seq, day: g.day, phase: g.phase, text }); };
export const PHASE = (g) => ({ setup: '還沒開始', night: `第 ${g.day} 夜`, day: `第 ${g.day} 天`, over: '已結束' }[g.phase]);

/* ---------- 開槍與殉情提醒 ---------- */
// 機械狼學到的角色。學的當下對方還沒填身分時，等填好再補
export const learnedOf = (g) => g.used.learned?.['機械狼'] || (g.roles[g.used.learnedSeat] ? canonRole(g.roles[g.used.learnedSeat]) : null);
function gunCheck(g, seat, role, cause) {
  const king = ['狼王', '覺醒狼王'].includes(role);
  if (role === '機械狼' && learnedOf(g) === '獵人') role = '獵人'; // 學到獵人後，開槍條件和獵人相同
  if (role === '白狼王') return cause === 'explode' ? { can: true, why: '自爆時可以帶走一名玩家' } : null;
  if (role !== '獵人' && !king) return null;
  if (cause === 'explode') return null;
  if (cause === 'dream' && role === '獵人') return { can: false, why: '被夢遊出局，不能開槍' };
  if (cause === 'poison') return { can: false, why: '被毒出局，不能開槍' };
  if (cause === 'fear') return { can: false, why: '當晚被夢魘恐懼，失去技能，不能開槍' };
  if (cause === 'follow') return { can: false, why: '跟隨出局，不能開槍' };
  // 手冊：殉情的獵人或狼王無法開槍（沒有寫到覺醒狼王）
  if (cause === 'charm') return role === '覺醒狼王' ? { can: null, why: '殉情出局，請依角色互動判定決定' } : { can: false, why: '殉情出局，不能開槍' };
  if (king && !missingRoles(g).length && !aliveOf(g).some((s) => campAt(g, s) === 'wolf')) return { can: false, why: '是場上最後一名狼人，不能開槍' };
  if (cause === 'wolf') return { can: true, why: '被狼人擊殺出局，可以開槍' };
  if (cause === 'exile') return { can: true, why: '被放逐出局，可以開槍' };
  // 社長確認（2027-01-01）：獵人代替小紅帽出局、被潛行者暗殺可以開槍；被黑蝙蝠反彈不能
  if (cause === 'bounce' && role === '獵人') return { can: false, why: '被黑蝙蝠反彈出局，不能開槍' };
  if (cause === 'hood' && role === '獵人') return { can: true, why: '代替小紅帽出局，可以開槍' };
  if (cause === 'stalk' && role === '獵人') return { can: true, why: '被潛行者暗殺出局，可以開槍' };
  return { can: null, why: '請依出局原因和角色互動判定決定能不能開槍' };
}
function knock(g, seats, cause, feared = null) {
  const hit = seats.filter((s) => isAlive(g, s));
  hit.forEach((s) => { g.out[s] = { day: g.day, phase: g.phase, cause: typeof cause === 'function' ? cause(s) : cause }; });
  // 全部出局後再判斷，才知道狼王是不是最後一狼
  hit.forEach((s) => {
    const role = canonRole(g.roles[s]);
    const why = g.out[s].cause;
    const { charmed, bound, idols } = g.used;
    // 尋香魅影：到下一晚前，綁定的一方出局，另一方跟隨出局
    if (bound?.includes(s)) {
      const other = bound.find((x) => x !== s);
      g.used.bound = null;
      g.used.once = { ...g.used.once, 尋香魅影: true };
      if (isAlive(g, other)) g.guns.push({ seat: s, role, kind: 'bind', target: other, can: true, why: `和 ${other} 號被尋香魅影綁定，${other} 號會跟隨出局` });
    }
    // 覺醒孤獨少女：偶像被放逐就轉為狼人，其他原因出局就繼承身分
    const girl = seatsOf(g).find((x) => canonRole(g.roles[x]) === '覺醒孤獨少女');
    if (girl && role && idols?.['覺醒孤獨少女'] === s && isAlive(g, girl) && !g.used.once?.['孤獨少女轉變']) {
      g.guns.push({ seat: s, role, kind: 'heir', target: girl, turn: why === 'exile', can: true, why: why === 'exile' ? `偶像被放逐，${girl} 號覺醒孤獨少女轉變為狼人陣營` : `偶像出局，${girl} 號覺醒孤獨少女繼承「${role}」` });
    }
    if (role === '狼美人' && charmed && isAlive(g, charmed)) g.guns.push({ seat: s, role, kind: 'charm', target: charmed, can: why !== 'duel', why: why === 'duel' ? `被騎士決鬥，${charmed} 號不會殉情` : `${charmed} 號被魅惑，會殉情出局` });
    const check = gunCheck(g, s, role, s === feared && why !== 'poison' ? 'fear' : why);
    if (check) g.guns.push({ seat: s, role, shots: role === '覺醒狼王' ? 2 : 1, ...check });
  });
}

/* ---------- 這一局 ---------- */
export function newGame(patch = {}) {
  const { game } = get();
  set({ game: blankGame({ seats: game.seats, board: game.board, names: game.names, host: game.host, winRule: game.winRule, sheriff: game.sheriff, ...patch }), undo: [] });
}
export const pickBoard = (name) => edit((g) => {
  g.board = name;
  const b = boardOf(g);
  if (b && b.players !== g.seats) resize(g, b.players);
  if (recording(g)) g.night = {}; // 夜間步驟跟著版型走，換了就從頭叫
}, recording(get().game) ? '更換版型' : null);
// 第一晚還沒有人出局時，換版型可以跟著改人數；之後人數就固定了
export const canResize = (g) => !recording(g) || (g.phase === 'night' && g.day === 1 && !Object.keys(g.out).length);
function resize(g, n) {
  g.seats = n;
  ['names', 'roles', 'camps', 'out', 'run'].forEach((k) => Object.keys(g[k]).forEach((s) => { if (Number(s) > n) delete g[k][s]; }));
  g.queue = []; g.at = 0; g.tied = [];
}
export const setSeats = (n) => edit((g) => { resize(g, n); const b = boardOf(g); if (b && b.players !== n) g.board = null; if (recording(g)) g.night = {}; }, recording(get().game) ? '更改人數' : null);
export const setRole = (seat, role) => edit((g) => { if (role) g.roles[seat] = role; else delete g.roles[seat]; delete g.camps[seat]; });

// 版型裡還沒分配出去的身分：{ 角色: 剩幾張 }。角色被重複分配時不會變成負數
export function cardsLeft(g) {
  const b = boardOf(g);
  if (!b) return {};
  const left = {};
  boardRoles(b).forEach((r) => { left[r] = (left[r] || 0) + 1; });
  Object.values(g.roles).forEach((r) => { if (left[r] > 0) left[r] -= 1; });
  return left;
}

/* ---------- 流程 ---------- */
export const start = () => edit((g) => {
  Object.assign(g, { phase: 'night', day: 1, startedAt: Date.now(), out: {}, run: {}, queue: [], at: 0, speech: {}, extra: [], tied: [], night: {}, log: [], votes: [] });
}, '開始記錄');

export const finishNight = (d) => edit((g) => {
  const n = g.night;
  (d.log || []).forEach((t) => note(g, t));
  if (n.saved) g.used.antidote = true;
  if (n.poison) g.used.poison = true;
  g.used.lastGuarded = n.guard || null;
  g.used.lastDreamed = d.dreamed || null;
  ['魔術師', '狼術師'].forEach((r) => { const p = n.swaps?.[r]; if (p?.length === 2) g.used.swapped[r] = [...(g.used.swapped[r] || []), ...p]; });
  const m = d.memo || {};
  g.used = { ...g.used, last: m.last || {}, once: { ...g.used.once, ...m.once }, idols: { ...g.used.idols, ...m.idols }, learned: { ...g.used.learned, ...m.learned }, charmed: m.charmed || null, cursed: m.cursed || null, silenced: m.silenced || null, bear: m.bear || null,
    learnedSeat: m.learnedSeat || g.used.learnedSeat || null, bound: m.bound || null, lastBound: m.lastBound || null }; // bound：尋香魅影，到下一晚前有效
  Object.entries(m.past || {}).forEach(([k, s]) => { g.used.past = { ...g.used.past, [k]: [...(g.used.past?.[k] || []), s] }; }); // 整場不能重複的對象（黑蝙蝠）
  g.night = {};
  g.vote = {}; g.election = {}; g.tied = []; g.dayClosed = false;
  g.pending = { seats: d.casualties, causes: d.causes || {}, feared: d.feared || null };
  g.phase = 'day';
  if (!(g.sheriff && !g.sheriffDone)) dawn(g);
}, '天亮');

function dawn(g) {
  const { causes, feared } = g.pending;
  const seats = g.pending.seats.filter((s) => isAlive(g, s)); // 競選時已經自爆的不重複公布
  g.pending = null;
  note(g, seats.length ? `公布死訊：${list(seats)}出局` : '公布死訊：平安夜');
  if (g.used.silenced && !seats.includes(g.used.silenced)) note(g, `${g.used.silenced} 號今天被禁言`);
  // 死訊算在夜晚的出局
  knock(g, seats, (s) => causes[s] || 'night', feared);
  seats.forEach((s) => { if (g.out[s]) g.out[s].phase = 'night'; });
}

const addVote = (g, record) => {
  const name = { exile: ['放逐投票', '放逐 PK 投票'], sheriff: ['警長投票', '警長 PK 投票'] }[record.type][record.isPk ? 1 : 0];
  g.votes.push({ n: ++g.seq, day: g.day, name, ...record });
};
export const startPk = (kind, record, seats) => edit((g) => {
  addVote(g, record);
  g[kind] = { pk: seats, ballots: {}, extras: {} };
  g.tied = seats;
}, '平票 PK');

// how：elected｜none（警徽流失）｜later（延到明天）
export const finishElection = (how, seat, record) => edit((g) => {
  const up = seatsOf(g).filter((s) => g.run[s]);
  const quit = up.filter((s) => g.run[s] === 'quit');
  if (up.length && !g.election.pk) note(g, `上警：${list(up)}${quit.length ? `；退水：${list(quit)}` : ''}`);
  if (record?.records.length) addVote(g, record);
  if (how === 'elected') { g.sheriffSeat = seat; g.chiefs = [...(g.chiefs || []), seat]; note(g, `${seat} 號當選警長`); }
  if (how === 'none') { g.badgeLost = true; note(g, '沒有警長，警徽流失'); }
  if (how === 'later') note(g, '警長競選中斷，延到隔天');
  g.sheriffDone = how !== 'later';
  g.election = {}; g.tied = [];
  dawn(g);
}, '警長競選');

export const saveVote = (record, out) => edit((g) => {
  if (record) addVote(g, record);
  g.dayClosed = true; g.vote = {};
  if (out?.reveal) { g.revealed[out.reveal] = true; note(g, `${out.reveal} 號翻牌為白痴，免疫放逐`); return; }
  if (out?.exile) {
    note(g, `放逐：${out.exile} 號出局`);
    knock(g, [out.exile], 'exile');
    const camp = campAt(g, out.exile);
    if (camp) g.used.exiled = { day: g.day, seat: out.exile, camp };
  } else note(g, record ? '平票，沒有人被放逐' : '沒有放逐投票');
}, '放逐投票');

export const CAUSES = { explode: '自爆', shoot: '開槍帶走', duel: '騎士決鬥', charm: '殉情', follow: '跟隨出局', other: '其他原因' };
export const recordOut = ({ cause, by, targets, text }) => edit((g) => {
  const t = list(targets);
  note(g, {
    explode: `${t}自爆出局`,
    shoot: `${by} 號開槍帶走 ${t}`,
    duel: `${by} 號騎士決鬥，${t}出局`,
    charm: `${t}殉情出局`,
    follow: `${t}跟隨出局`,
    other: `${t}出局${text ? `（${text}）` : ''}`
  }[cause]);
  if (cause === 'shoot') g.guns = g.guns.filter((x) => !(x.seat === by && !x.kind));
  if (cause === 'charm') g.guns = g.guns.filter((x) => x.kind !== 'charm');
  if (cause === 'follow') g.guns = g.guns.filter((x) => x.kind !== 'bind');
  // 自爆、決鬥到狼人之後直接入夜，今天不會有放逐投票
  if (cause === 'explode' || (cause === 'duel' && !targets.includes(by))) g.dayClosed = true;
  knock(g, targets, cause);
}, '出局');
export const dropGun = (gun, text) => edit((g) => { g.guns = g.guns.filter((x) => !(x.seat === gun.seat && x.kind === gun.kind)); if (text) note(g, text); }, '開槍處理');
// 覺醒孤獨少女：轉變為狼人，或繼承偶像的身分
export const inherit = (gun) => edit((g) => {
  const girl = gun.target;
  g.guns = g.guns.filter((x) => x.kind !== 'heir');
  g.used.once = { ...g.used.once, 孤獨少女轉變: true };
  if (gun.turn) g.camps[girl] = 'wolf';
  else {
    g.roles[girl] = gun.role;
    delete g.camps[girl];
    if (gun.role === '女巫') Object.assign(g.used, { antidote: false, poison: false }); // 繼承女巫會獲得兩瓶藥劑
    if (gun.role === '攝夢人') g.used.lastDreamed = null;
  }
  note(g, gun.turn ? `${girl} 號覺醒孤獨少女轉變為狼人陣營` : `${girl} 號覺醒孤獨少女繼承「${gun.role}」`);
}, '覺醒孤獨少女');
export const revive = (seat) => edit((g) => { delete g.out[seat]; g.guns = g.guns.filter((x) => x.seat !== seat); note(g, `${seat} 號恢復存活`); }, '恢復存活');
export const moveBadge = (seat) => edit((g) => {
  note(g, seat ? `${g.sheriffSeat} 號把警徽移交給 ${seat} 號` : `${g.sheriffSeat} 號撕毀警徽`);
  g.sheriffSeat = seat; if (seat) g.chiefs = [...(g.chiefs || []), seat]; else g.badgeLost = true;
}, '警徽');
// 加時：計時器自動記，或上帝手動記
export const addExtra = (seat) => edit((g) => { g.extra = [...(g.extra || []), { day: g.day, seat }]; });
export const dropExtra = (seat) => edit((g) => { const i = g.extra.findLastIndex((x) => x.seat === seat && x.day === g.day); if (i >= 0) g.extra.splice(i, 1); });
export const extraToday = (g) => countExtra((g.extra || []).filter((x) => x.day === g.day));
export const countExtra = (list) => list.reduce((o, x) => ({ ...o, [x.seat]: (o[x.seat] || 0) + 1 }), {});
export const extraText = (count) => Object.entries(count).map(([s, n]) => `${s} 號${n > 1 ? ` ${n} 次` : ''}`).join('、');
// 只有上帝看得到的提醒
export const reminders = (g) => [
  g.used.bear && `熊${g.used.bear === 'roar' ? '咆哮了' : '沒有咆哮'}，天亮時公布`,
  g.used.silenced && isAlive(g, g.used.silenced) && `${g.used.silenced} 號今天被禁言`,
  g.used.cursed && isAlive(g, g.used.cursed) && `${g.used.cursed} 號被詛咒，放逐投票時自動加 1 票，投票結束後再公布`,
  g.used.charmed && isAlive(g, g.used.charmed) && `${g.used.charmed} 號被魅惑，狼美人出局時會殉情`,
  g.used.bound?.every((s) => isAlive(g, s)) && `${g.used.bound.join('、')} 號被尋香魅影綁定，一方出局時會提醒你處理`
].filter(Boolean);
export const addNote = (text) => edit((g) => note(g, text), '備註');
export const enterNight = () => edit((g) => {
  Object.assign(g, { phase: 'night', day: g.day + 1, night: {}, vote: {}, tied: [], guns: [], queue: [], at: 0 });
}, '入夜');

/* ---------- 結果 ---------- */
// 占哪一邊的坑。混血兒、祈求者、超級黑市商人換了陣營，手冊寫明占的坑不變；其他人換陣營後照新的陣營算
const KEEP = ['混血兒', '祈求者', '超級黑市商人'];
const pit = (g, s) => (KEEP.includes(canonRole(g.roles[s])) ? slotCamp(g.roles[s]) : g.camps[s] || (campAt(g, s) === 'wolf' ? 'wolf' : slotCamp(g.roles[s])));
// 有人還沒填身分時，只要出局的人都填了、版型的牌也對得上，就知道場上剩下哪些牌。對不上就回傳 null
function hidden(g) {
  const missing = missingRoles(g);
  if (!missing.length) return [];
  const left = Object.entries(cardsLeft(g)).flatMap(([r, n]) => Array(n).fill(r));
  return left.length === missing.length && missing.every((s) => isAlive(g, s)) ? left : null;
}
export const canJudge = (g) => hidden(g) !== null;
// 版型另外寫的獲勝條件、還存活的第三方：有的話不能只看屠邊
export const winRules = (g) => (boardOf(g)?.notices || []).filter((n) => /獲勝|勝利/.test(n));
export const thirdAlive = (g) => aliveOf(g).filter((s) => campAt(g, s) === 'third');
// 依存活的人推算是不是分出勝負。只提醒，由上帝確認後才結束
export function suggestWinner(g) {
  const extra = hidden(g);
  if (!extra) return null;
  const count = (all, camp) => seatsOf(g).filter((s) => g.roles[s] && (all || (isAlive(g, s) && !g.revealed[s])) && pit(g, s) === camp).length + extra.filter((r) => slotCamp(r) === camp).length;
  const wolfish = (s) => g.roles[s] && campAt(g, s) === 'wolf';
  const mixed = (s) => canonRole(g.roles[s]) === '混血兒';
  const anyWolf = seatsOf(g).some(wolfish) || extra.some((r) => campOf(r) === 'wolf');
  const good = anyWolf && !aliveOf(g).some((s) => wolfish(s) && !mixed(s)) && !extra.some((r) => campOf(r) === 'wolf');
  const god = count(true, 'god') > 0 && !count(false, 'god');
  const folk = count(true, 'villager') > 0 && !count(false, 'villager');
  const wolves = g.winRule === 'all_kill' ? (!count(false, 'god') && !count(false, 'villager') ? '好人全部出局' : '') : god ? '神職全部出局' : folk ? '平民全部出局' : '';
  if (!good && !wolves) return null;
  const third = thirdAlive(g);
  const open = aliveOf(g).filter((s) => campAt(g, s) === 'variable');
  const lastBlade = good && seatsOf(g).find((s) => canonRole(g.roles[s]) === '血月使徒' && g.out[s]?.cause === 'exile' && g.out[s].day === g.day && g.phase === 'day');
  const halfWolf = good && aliveOf(g).find((s) => wolfish(s) && mixed(s));
  const notes = [
    good && wolves && '兩邊同時達成條件，請依「狼刀在先」等規則判斷。',
    g.guns.some((x) => x.can !== false) && '還有開槍或殉情等事項沒處理，請先處理再判斷。',
    lastBlade && `${lastBlade} 號血月使徒是最後一狼被放逐，還能再擊殺一晚。`,
    halfWolf && `${halfWolf} 號混血兒的榜樣是狼人，請確認是不是分出勝負。`,
    third.length > 0 && `第三方還存活：${third.map((s) => `${s} 號${g.roles[s]}`).join('、')}。`,
    open.length > 0 && `${open.map((s) => `${s} 號${g.roles[s]}`).join('、')}還在場，陣營可能改變。`
  ].filter(Boolean);
  const unsure = Boolean((good && wolves) || lastBlade || halfWolf || third.length || winRules(g).length);
  return { winner: unsure ? null : good ? 'good' : 'wolves', reason: [good && '狼人全部出局', wolves].filter(Boolean).join('；'), notes, key: aliveOf(g).join() + Object.keys(g.revealed).join('!') };
}
