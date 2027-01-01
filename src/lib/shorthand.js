import { boardRoles, campOf, canonRole, handbook } from './handbook';
import { VAGUE } from './notes';
import { get, set } from './store';

// 把一行簡單的記錄讀成一局，例如「1/1 機通 機械狼 敗 學女巫」「1/1 迷霧裝甲 裝甲女巫 敗」
// 版型簡稱的判讀（findBoards）：先比名稱，再比版型裡的角色，最後容許打錯一個字；有寫身分時，優先選有那個身分的版型
// 有好幾個可能時不猜，交給使用者選；選過的簡稱會記住（store 的 short）

// 簡體字和常見異體字先換成手冊的寫法
const FROM = '乱来备儿动胜员园图梦学审宝寻对导尸师从复恶恋战换摄败时昼书会机归僵决潜乌无炼灯营独获猎盗种红纯级线纵习圣声号蚀术卫装觉许注诡谍识变猫贵贼赢迹踪轮输邻镜铁长阵隐双云雾灵预风馆驼骇骑魇鸦鹅龙癡靨饜跡';
const TO = '亂來備兒動勝員園圖夢學審寶尋對導屍師從復惡戀戰換攝敗時晝書會機歸殭決潛烏無煉燈營獨獲獵盜種紅純級線縱習聖聲號蝕術衛裝覺許註詭諜識變貓貴賊贏蹟蹤輪輸鄰鏡鐵長陣隱雙雲霧靈預風館駝駭騎魘鴉鵝龍痴魘魘蹟';
const tidy = (s) => [...s.normalize('NFKC')].map((c) => { const i = FROM.indexOf(c); return i < 0 ? c : TO[i]; }).join('').trim();
const inOrder = (word, full) => { let i = 0; for (const c of full) if (c === word[i]) i += 1; return i === word.length; };
const pad = (n) => String(n).padStart(2, '0');
export const isoDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// 手冊沒有的名稱照打的記，只拿掉會影響判讀的空格和標點
export const plain = (s) => tidy(s).replace(/[\s(),、・|;]+/g, '').slice(0, 30);

/* ---------- 版型 ---------- */
const LEVELS = [(w, n) => n === w, (w, n) => n.startsWith(w), (w, n) => n.includes(w), (w, n) => w.length > 1 && n[0] === w[0] && inOrder(w, n), (w, n) => w.length > 1 && inOrder(w, n)];
// 幾乎每個版型都有的角色。簡稱沒提到也正常；其他角色沒提到，就比較不像這個版型
const COMMON = ['狼人', '平民', '預言家', '女巫', '獵人', '守衛', '白痴'];
// 口頭上的叫法，從角色名稱的開頭看不出來的才需要寫
const NICK = { 狼王: ['黑狼王', '黑狼'], 狼人: ['小狼', '普狼', '普通狼人', '普通狼'], 平民: ['村民', '民'], 狼兄: ['兄'], 狼弟: ['弟'], 守墓人: ['墓'], 夢魘: ['魘'], 狼美人: ['美人', '美'], 魔術師: ['術'], 女巫: ['巫'], 烏鴉: ['鴉'], 咒狐: ['狐'], 尋香魅影: ['香'], 石像鬼: ['像鬼'] };
const namesOf = (role) => [role, ...(handbook().roles[canonRole(role)]?.aliases || [])].map(tidy);
const castOf = (b) => [...new Set(boardRoles(b).map(canonRole))];
export const hasRole = (b, role) => castOf(b).includes(canonRole(role));
// 這幾個字像不像這個角色：0 開頭相符，1 叫法或中間的字，null 不像
function piece(word, role) {
  const names = namesOf(role);
  if (names.some((n) => n[0] === word[0] && inOrder(word, n))) return 0;
  if (NICK[role]?.includes(word)) return 1;
  return word.length > 1 && names.some((n) => n.includes(word)) ? 1 : null;
}
// 整個簡稱能不能拆成這個版型的角色，例如 狼王奇商 → 狼王＋奇蹟商人。回傳沒提到的特殊角色數和不確定程度，越小越像
function cast(word, b) {
  const roles = castOf(b);
  let best = null;
  const walk = (at, used, cost) => {
    if (at === word.length) {
      const miss = roles.filter((r) => !used.includes(r) && !COMMON.includes(r)).length;
      const odd = used.some((r) => !COMMON.includes(r) && b.name.includes(r)) ? 0 : 1; // 名稱裡有提到的角色，比較像
      const score = miss * 10 + cost + odd;
      if (!best || score < best.score) best = { score, miss };
      return;
    }
    for (let to = word.length; to > at; to -= 1) for (const r of roles) {
      const c = used.includes(r) ? null : piece(word.slice(at, to), r);
      if (c !== null) walk(to, [...used, r], cost + c);
    }
  };
  walk(0, [], 0);
  return best;
}
const typo = (a, b) => { // 差一個字以內
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i += 1;
  let j = 0; while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j += 1;
  return Math.max(a.length, b.length) - i - j <= 1;
};
// 回傳 { hits: 可能的版型（一個就是認得）, near: 認得但不是很確定時，其他也有可能的, named: 是從名稱認出來的 }
let memo = { book: null, short: null, map: new Map() };
export function guessBoard(word, role = null) {
  const book = handbook();
  const { short } = get();
  if (memo.book !== book || memo.short !== short) memo = { book, short, map: new Map() };
  const key = `${word}|${role || ''}`;
  if (!memo.map.has(key)) memo.map.set(key, findBoard(word, role));
  return memo.map.get(key);
}
function findBoard(word, role) {
  const { boards } = handbook();
  const known = get().short[word];
  if (known && (known === word || boards.some((b) => b.name === known))) return { hits: [known], near: [], named: true };
  const fits = role && !VAGUE.some((v) => v[0] === role) ? (b) => hasRole(b, role) : () => true;
  const names = (b) => [b.name, ...b.aliases].map(tidy);
  const groups = LEVELS.map((ok) => boards.filter((b) => names(b).some((n) => ok(word, n))));
  // 兩個字的簡稱，剛好相連的字不一定同一個意思（狼魔：機械「狼魔」術師、「狼」王「魔」術師），一起列出來
  if (word.length === 2 && groups[2].length) groups[2] = [...new Set([...groups[3], ...groups[2]])];
  const at = groups.findIndex((g) => g.length);
  if (at === 0) return { hits: [groups[0][0].name], near: [], named: true };
  // 名稱和角色都找，先看名稱
  const byCast = word.length > 1 ? boards.map((b) => ({ b, c: cast(word, b) })).filter((x) => x.c).sort((x, y) => x.c.score - y.c.score) : [];
  const low = byCast[0]?.c.score;
  if (low < 10) groups.push(byCast.filter((x) => x.c.score === low).map((x) => x.b));
  const order = [...new Set([...groups.flat(), ...byCast.map((x) => x.b)])];
  const name = (l) => l.map((b) => b.name);
  const first = groups.find((g) => g.length);
  if (first) {
    const good = first.filter(fits);
    if (good.length === 1) return { hits: name(good), near: at === 1 || at === 2 ? [] : name(order.filter((b) => b !== good[0] && fits(b))).slice(0, 3), named: at > 0 };
    if (good.length) return { hits: name(good), near: [], named: at > 0 };
    // 最像的版型沒有這個身分：其他也像、而且有這個身分的，一起列出來問
    const other = order.filter((b) => !first.includes(b) && fits(b)).slice(0, 4);
    return { hits: name([...first, ...other]), near: [], named: at > 0 };
  }
  const wide = byCast.filter((x) => fits(x.b));
  if (wide.length || byCast.length) { const l = (wide.length ? wide : byCast).slice(0, 6); return { hits: name(l.map((x) => x.b)), near: [], named: false, ask: true }; }
  const close = word.length > 2 ? boards.filter((b) => names(b).some((n) => typo(word, n))) : [];
  return { hits: name(close), near: [], named: false, ask: close.length > 0 && word.length < 5 };
}
export const learn = (word, board) => { if (word && board && !handbook().boards.some((b) => b.name === word)) set({ short: { ...get().short, [word]: board } }); };

/* ---------- 身分 ---------- */
const exactRole = (w) => {
  const nick = Object.keys(NICK).find((r) => w.length > 1 && NICK[r].includes(w));
  if (nick) return nick;
  if (VAGUE.some((v) => v[0] === w)) return w;
  const { roles } = handbook();
  const hit = Object.keys(roles).find((r) => tidy(r) === w || roles[r].aliases.some((a) => tidy(a) === w));
  return hit || (roles[canonRole(w)] ? canonRole(w) : null);
};
const like = (word, roles) => {
  for (const ok of LEVELS) { const hit = roles.filter((r) => namesOf(r).some((n) => ok(word, n))); if (hit.length) return hit; }
  return roles.filter((r) => piece(word, r) !== null);
};
function findRoles(word, boardName) {
  const { roles, boards } = handbook();
  const exact = exactRole(word);
  const board = boards.find((b) => b.name === boardName);
  const mine = board ? castOf(board) : [];
  if (exact && (!board || mine.includes(exact) || VAGUE.some((v) => v[0] === exact))) return [exact];
  // 說「狼王」但版型裡是「白狼王」、說「預言家」但版型裡是「覺醒預言家」
  if (exact) { const near = mine.filter((r) => r.includes(exact)); return near.length ? near : [exact]; }
  const hit = like(word, mine);
  return hit.length ? hit : word.length > 1 ? like(word, Object.keys(roles)) : [];
}
// 一個詞裡有兩件事（社長確認，2027-01-01）：
// 「裝甲女巫」「百變熊」「盜寶攝夢人」→ 身分是前面那個，另一個寫進備註。前面是狼人陣營就算狼人
// 「傀儡獵人」「幸運女巫」→ 身分是後面那個，狀態寫進備註，陣營照手冊改
// 會學習的角色看手冊的技能說明；其他會拿到別的身分的角色寫在 TAKES
const TAKES = { 百變狼王: '變成', 盜寶大師: '底牌', 蝕日侍女: '吞噬', 祈求者: '祈求', 影子: '繼承', 覺醒孤獨少女: '繼承', 混血兒: '榜樣', 盜賊: '選' };
const FOLLOW = ['影子', '覺醒孤獨少女', '混血兒', '盜賊']; // 手冊寫明勝負跟著另一個身分的
const takes = (r) => ((handbook().roles[r]?.text || '').includes('：學習】') ? '學' : TAKES[r]);
const campBy = (r) => { const c = r === '狼' ? 'wolf' : r === '第三方' ? 'third' : VAGUE.some((v) => v[0] === r) ? 'good' : campOf(r); return c === 'variable' ? null : c === 'wolf' || c === 'third' ? c : 'good'; };
const STATES = [[/^幸運兒?/, '幸運兒', () => null], [/^傀儡/, '傀儡', (cast) => (cast.includes('吸血鬼騎士') ? 'third' : 'wolf')], [/^轉化者?/, '轉化者', () => 'wolf'], [/^感染者?/, '感染者', (cast) => (cast.includes('種狼') ? 'wolf' : null)], [/^新郎/, '新郎', () => 'third'], [/^證婚人?/, '證婚人', () => 'third']];
function phrase(word, board) {
  const mine = board ? castOf(board) : Object.keys(handbook().roles);
  const one = (w) => { const exact = exactRole(w); if (exact) return !board || VAGUE.some((v) => v[0] === exact) || mine.includes(exact) ? exact : null; const hit = board || w.length > 1 ? like(w, mine) : []; return hit.length === 1 ? hit[0] : null; };
  for (let i = word.length - 1; i > 0; i -= 1) {
    const [a, b] = [word.slice(0, i), word.slice(i).replace(/^(學習?到?了?|變成?|底牌|吞噬|繼承|榜樣是?|選了?|祈求)/, '')];
    const able = mine.filter(takes);
    const close = able.filter((r) => piece(a, r) === 0);
    const who = close.length ? close : able.filter((r) => piece(a, r) !== null);
    const what = b && who.length === 1 ? one(b) : null;
    if (what) return { role: who[0], note: `${takes(who[0])}${what}`, camp: FOLLOW.includes(who[0]) ? campBy(what) : null, take: true };
  }
  for (const [re, name, camp] of STATES) { const rest = word.replace(re, ''); const role = rest !== word && rest ? one(rest) : null; if (role) return { role, note: name, camp: camp(mine) }; }
  // 前面多了不認得的字、後面是這個版型的身分：多的字放備註
  if (board) for (let i = 1; i < word.length; i += 1) { const role = exactRole(word.slice(i)); if (role && mine.includes(role)) return { role, note: word.slice(0, i), loose: true }; }
  return null;
}
// 有這個角色的版型，配置和原本的版型最接近的放前面。身分和版型對不起來時給使用者參考
export function boardsWith(role, from) {
  const { boards } = handbook();
  const old = boards.find((b) => b.name === from);
  const mine = old ? castOf(old) : [];
  const gap = (b) => { const c = castOf(b); return c.filter((r) => !mine.includes(r)).length + mine.filter((r) => !c.includes(r)).length; };
  return boards.filter((b) => b !== old && hasRole(b, role)).map((b) => [gap(b), b.name]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}
export const clash = (boardName, role) => {
  const b = handbook().boards.find((x) => x.name === boardName);
  return Boolean(b && role && !VAGUE.some((v) => v[0] === role) && !hasRole(b, role));
};

/* ---------- 日期與勝敗 ---------- */
const DAYS = { 今天: 0, 今日: 0, 昨天: 1, 昨日: 1, 昨晚: 1, 前天: 2 };
function readDay(text) {
  const m = /(?:(\d{4})\s*[/.\-年]\s*)?(\d{1,2})\s*[/.\-月]\s*(\d{1,2})日?/.exec(text);
  if (!m) {
    const near = Object.keys(DAYS).find((w) => text.includes(w));
    return near ? { rest: text.replace(near, ' '), date: isoDay(new Date(Date.now() - DAYS[near] * 864e5)) } : { rest: text, date: null };
  }
  const [all, y, mo, d] = m;
  const now = new Date();
  const real = (year) => { const x = new Date(year, mo - 1, d); return x.getMonth() === mo - 1 && x.getDate() === Number(d) ? x : null; };
  let day = real(Number(y) || now.getFullYear());
  // 沒寫年份、日期又在未來，就是去年的
  if (day && !y && isoDay(day) > isoDay(now)) day = real(now.getFullYear() - 1);
  if (!day) return { rest: text.replace(all, ' '), date: null, bad: all };
  return { rest: text.replace(all, ' '), date: isoDay(day) };
}
const WIN = '勝利|獲勝|勝|贏';
const LOSE = '戰敗|敗北|失敗|敗|輸';
const SIDE = { 好人: 'good', 狼人: 'wolf', 第三方: 'third' };
// 勝敗後面的字是備註。「女巫 狼人勝」這種寫哪邊贏的，留給 readLine 依身分換算
function readResult(text) {
  const team = new RegExp(`(?:^|[\\s(])(好人|狼人|第三方)(?:陣營)?(?:${WIN})(?=[\\s)]|$)\\)?`).exec(text);
  if (team && text.slice(0, team.index).trim().split(/\s+/).length > 1) return { rest: text.slice(0, team.index), win: null, team: SIDE[team[1]], note: text.slice(team.index + team[0].length) };
  const m = new RegExp(`\\(\\s*(${WIN}|${LOSE})\\s*\\)`).exec(text) || new RegExp(`(?:^|\\s)(${WIN}|${LOSE})(?=\\s|$)`).exec(text) || new RegExp(`(${WIN}|${LOSE})(?=\\s|$|[學,。!])`).exec(text);
  if (!m) return { rest: text, win: null, note: '' };
  const win = new RegExp(`^(${WIN})$`).test(m[1]);
  const before = text.slice(0, m.index);
  return before.trim() ? { rest: before, win, note: text.slice(m.index + m[0].length) } : { rest: text.slice(m.index + m[0].length), win, note: '' };
}

// 沒有空格時，從哪裡拆開：前面認得出版型、後面認得出身分，身分越長越好
function split(w) {
  const tight = (b, name) => { const two = phrase(b, handbook().boards.find((x) => x.name === name) || null); return two && !two.loose; };
  const found = [];
  for (let i = 1; i < w.length; i += 1) {
    const [a, b] = [w.slice(0, i), w.slice(i)];
    const exact = exactRole(b);
    const g = guessBoard(a, exact);
    if (exact) found.push({ a, b, rank: (g.named ? 0 : g.hits.length ? 1 : 2) });
    else if (g.named && g.hits.length === 1 && tight(b, g.hits[0])) found.push({ a, b, rank: 0 });
    else if (g.named && g.hits.length === 1 && findRoles(b, g.hits[0]).length === 1 && hasRole(handbook().boards.find((x) => x.name === g.hits[0]) || { config: {} }, findRoles(b, g.hits[0])[0])) found.push({ a, b, rank: 3 });
  }
  return found.sort((x, y) => x.rank - y.rank)[0];
}

export function readLine(line) {
  const [head, ...tail] = tidy(line).split(/備註\s*:/);
  const day = readDay(head);
  let me = null;
  const number = (s) => s.replace(/\(?\s*(\d{1,2})\s*號\s*\)?/, (all, n) => { me = Number(n); return ' '; });
  const res = readResult(day.rest);
  if (/^\s*\(?\s*\d{1,2}\s*號\s*\)?\s*$/.test(res.note)) res.note = number(res.note); // 「敗 5號」是自己的號碼；夾在備註裡的號碼不是
  const notes = [];
  // 括號裡不是勝敗的字、「學到某某」也是備註
  const rest = number(res.rest).replace(/\(([^()]*)\)/g, (all, t) => { notes.push(t); return ' '; }).replace(/[()]/g, ' ');
  let words = rest.split(/[\s,、・|;]+/).filter(Boolean).filter((w) => { const m = /^(學習?到?了?)(.+)$/.exec(w); if (!m || !findRoles(m[2]).length) return true; notes.push(w); return false; });
  notes.push(res.note.replace(/[()]/g, ' '), tail.join(' '));
  // 整串本身就是版型（例如 狼王守衛）則不拆
  const study = (w) => !guessBoard(w).named && Boolean(phrase(w, null)?.take); // 只寫「裝甲女巫」
  // 開頭就是完整的版型名稱、後面剛好是身分，直接拆開
  const start = words.length === 1 && !handbook().boards.some((b) => tidy(b.name) === words[0]) && handbook().boards.filter((b) => words[0].startsWith(tidy(b.name))).sort((a, b) => b.name.length - a.name.length)[0];
  const after = start ? words[0].slice(start.name.length) : '';
  if (start && (exactRole(after) || phrase(after, start)?.take)) words = [start.name, words[0].slice(start.name.length)];
  if (words.length === 1 && !exactRole(words[0]) && !guessBoard(words[0]).named && !study(words[0])) { const cut = split(words[0]); if (cut) words = [cut.a, cut.b]; }
  // 前面幾個詞就是版型時，剩下的都屬於身分，例如「迷霧裝甲 裝甲 女巫」
  if (words.length > 2) for (let k = words.length - 1; k > 0; k -= 1) if (guessBoard(words.slice(0, k).join('')).named) { words = [words.slice(0, k).join(''), words.slice(k).join('')]; break; }
  // 身分寫在前面也認得。兩個都說得通時，照「版型 身分」的順序
  if (words.length > 1 && !exactRole(words.at(-1)) && exactRole(words[0]) && (guessBoard(words.at(-1)).named || !guessBoard(words[0]).named)) words = [...words.slice(1), words[0]];
  const single = words.length === 1 && (exactRole(words[0]) || study(words[0]));
  const roleWord = words.length > 1 || single ? words.at(-1) : '';
  const boardWord = words.slice(0, roleWord ? -1 : undefined).join('').slice(0, 30);
  const guess = boardWord ? guessBoard(boardWord, roleWord && exactRole(roleWord)) : { hits: [], near: [] };
  let boards = guess.hits;
  // 身分是簡稱時，用它再縮小一次範圍
  if (boards.length > 1 && roleWord && !exactRole(roleWord)) { const fit = boards.filter((n) => like(roleWord, castOf(handbook().boards.find((b) => b.name === n))).length || phrase(roleWord, handbook().boards.find((b) => b.name === n))); if (fit.length) boards = fit; }
  const one = boards.length === 1 && !guess.ask;
  const board = one ? boards[0] : boardWord;
  // 先當成一個角色看；認不出來，或版型裡沒有這個角色，再當成兩件事看
  const book = handbook().boards.find((b) => b.name === board) || null;
  let roles = roleWord ? findRoles(roleWord, board) : [];
  const two = roleWord && !exactRole(roleWord) && (!roles.length || (book && !roles.some((r) => hasRole(book, r)))) ? phrase(roleWord, book) : null;
  if (two) { roles = [two.role]; notes.unshift(two.note); }
  const role = roles.length === 1 ? roles[0] : roleWord;
  const camp = role && handbook().roles[role] ? campOf(role) : null;
  const win = res.team ? (camp && camp !== 'variable' ? (camp === 'wolf' || camp === 'third' ? camp : 'good') === res.team : null) : res.win;
  const warn = [];
  if (day.bad) warn.push(`看不懂日期「${day.bad}」，先記成今天`);
  if (!boardWord) warn.push('沒有寫版型');
  else if (!boards.length || (one && board === boardWord && !handbook().boards.some((b) => b.name === boardWord))) warn.push(`「${boardWord}」不在手冊上，會照你打的記`);
  if (!roleWord) warn.push('沒有寫身分');
  else if (!roles.length) warn.push(`「${roleWord}」不在手冊上，會照你打的記`);
  if (win === null) warn.push('沒有寫勝敗');
  const note = notes.map((t) => t.replace(/^[\s,，、：:#]*(備註|註)?[\s：:]*/, '').trim()).filter(Boolean).join(' ').replace(/,/g, '，').slice(0, NOTE);
  return { date: day.date, board, role, camp: two?.camp || null, win, me, note, boardWord, boards: one ? [] : boards, near: one ? guess.near : [], roleWord, roles: roles.length > 1 ? roles : [], warn };
}
export const NOTE = 100; // 備註最多幾個字
