import { boardRoles, canonRole, handbook } from './handbook';
import { VAGUE } from './notes';
import { get, set } from './store';

// 把一行簡單的記錄讀成一局，例如「12/31 機通 狼人（敗）」
// 版型可以打簡稱：簡稱的每個字依順序出現在手冊的版型名稱裡就認得，例如 機通 → 機械狼通靈師
// 對到不只一個時不猜，交給使用者選；選過的簡稱會記住（store 的 short）
const tidy = (s) => s.normalize('NFKC').replace(/癡/g, '痴').trim();
const inOrder = (word, full) => { let i = 0; for (const c of full) if (c === word[i]) i += 1; return i === word.length; };
const pad = (n) => String(n).padStart(2, '0');
export const isoDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// 由準到鬆逐級比對，同一級有好幾個就全部列為候選
function match(word, items) {
  const levels = [(n) => n === word, (n) => n.startsWith(word), (n) => n.includes(word), (n) => word.length > 1 && n[0] === word[0] && inOrder(word, n), (n) => word.length > 1 && inOrder(word, n)];
  for (const ok of levels) {
    const hit = [...new Set(items.filter(([, names]) => names.some((n) => ok(tidy(n)))).map(([key]) => key))];
    if (hit.length) return hit;
  }
  return [];
}
// 手冊沒有的名稱照打的記，只拿掉會影響判讀的空格和標點
export const plain = (s) => tidy(s).replace(/[\s(),、・|;]+/g, '');
export function findBoards(word) {
  const { boards } = handbook();
  const known = get().short[word];
  if (known && (known === word || boards.some((b) => b.name === known))) return [known]; // known === word：選過「就記這個名稱」
  return match(word, boards.map((b) => [b.name, [b.name, ...b.aliases]]));
}
export const learn = (word, board) => { if (word && board && !handbook().boards.some((b) => b.name === word)) set({ short: { ...get().short, [word]: board } }); };

const exactRole = (w) => {
  if (w === '村民') return '平民';
  if (VAGUE.some((v) => v[0] === w)) return w;
  const { roles } = handbook();
  const hit = Object.keys(roles).find((r) => tidy(r) === w || roles[r].aliases.some((a) => tidy(a) === w));
  return hit || (roles[canonRole(w)] ? canonRole(w) : null);
};
function findRoles(word, boardName) {
  const { roles, boards } = handbook();
  const exact = exactRole(word);
  if (exact) return [exact];
  const board = boards.find((b) => b.name === boardName);
  const named = (list) => list.map((r) => [canonRole(r), [r, ...(roles[canonRole(r)]?.aliases || [])]]);
  const mine = board ? match(word, named(boardRoles(board))) : [];
  return mine.length ? mine : word.length > 1 ? match(word, named(Object.keys(roles))) : [];
}

function readDay(text) {
  const m = /(?:(\d{4})\s*[/.\-年]\s*)?(\d{1,2})\s*[/.\-月]\s*(\d{1,2})日?/.exec(text);
  if (!m) return { rest: text, date: null };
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
function readResult(text) {
  const m = new RegExp(`\\(\\s*(${WIN}|${LOSE})\\s*\\)`).exec(text) || new RegExp(`(?:^|\\s)(${WIN}|${LOSE})(?=\\s|$)`).exec(text) || new RegExp(`(${WIN}|${LOSE})\\s*$`).exec(text);
  return m ? { rest: text.replace(m[0], ' '), win: new RegExp(`^(${WIN})$`).test(m[1]) } : { rest: text, win: null };
}

export function readLine(line) {
  const day = readDay(tidy(line));
  const res = readResult(day.rest);
  let me = null;
  const rest = res.rest.replace(/(\d{1,2})\s*號/, (all, n) => { me = Number(n); return ' '; }).replace(/[()]/g, ' ');
  let words = rest.split(/[\s,、・|;]+/).filter(Boolean);
  // 沒有空格時，結尾若是角色就拆開；整串本身就是版型（例如 狼王守衛）則不拆
  if (words.length === 1 && !exactRole(words[0]) && !findBoards(words[0]).length) {
    const w = words[0];
    for (let i = 1; i < w.length; i += 1) if (exactRole(w.slice(i))) { words = [w.slice(0, i), w.slice(i)]; break; }
  }
  // 身分寫在前面也認得。兩個都說得通時，照「版型 身分」的順序
  if (words.length > 1 && !exactRole(words.at(-1)) && exactRole(words[0]) && (findBoards(words.at(-1)).length || !findBoards(words[0]).length)) words = [...words.slice(1), words[0]];
  const single = words.length === 1 && exactRole(words[0]) && words[0] !== '';
  const roleWord = words.length > 1 || single ? words.at(-1) : '';
  const boardWord = words.slice(0, roleWord ? -1 : undefined).join('');
  const boards = boardWord ? findBoards(boardWord) : [];
  const board = boards.length === 1 ? boards[0] : boardWord;
  const roles = roleWord ? findRoles(roleWord, board) : [];
  const role = roles.length === 1 ? roles[0] : roleWord;
  const warn = [];
  if (day.bad) warn.push(`看不懂日期「${day.bad}」，先記成今天`);
  if (!boardWord) warn.push('沒有寫版型');
  else if (!boards.length || (boards[0] === boardWord && !handbook().boards.some((b) => b.name === boardWord))) warn.push(`「${boardWord}」不在手冊上，會照你打的記`);
  if (!roleWord) warn.push('沒有寫身分');
  else if (!roles.length) warn.push(`「${roleWord}」不在手冊上，會照你打的記`);
  if (res.win === null) warn.push('沒有寫勝敗');
  return { date: day.date, board, role, win: res.win, me, boardWord, boards: boards.length > 1 ? boards : [], roleWord, roles: roles.length > 1 ? roles : [], warn };
}
