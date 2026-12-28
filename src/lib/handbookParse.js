// 讀取社團手冊網站（index.html）裡的資料。
// 手冊的資料寫成 JavaScript 物件，這裡只「讀字面資料」，不會執行手冊的程式碼。

function parseLiteral(src, start) {
  let i = start;
  const fail = (m) => { throw new Error(`手冊資料解析失敗（位置 ${i}）：${m}`); };
  const skip = () => {
    for (;;) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src[i] === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (src[i] === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i); if (i < 0) fail('註解沒有結尾'); i += 2; continue; }
      return;
    }
  };
  const str = () => {
    const q = src[i++];
    let out = '';
    while (i < src.length && src[i] !== q) {
      if (src[i] === '\\') {
        const c = src[i + 1];
        i += 2;
        if (c === 'n') out += '\n';
        else if (c === 't') out += '\t';
        else if (c === 'u') { out += String.fromCharCode(parseInt(src.slice(i, i + 4), 16)); i += 4; }
        else if (c !== '\n') out += c;
      } else out += src[i++];
    }
    if (i >= src.length) fail('文字沒有結尾');
    i++;
    return out;
  };
  const value = () => {
    skip();
    const c = src[i];
    if (c === "'" || c === '"') return str();
    if (c === '[') {
      i++;
      const arr = [];
      for (;;) {
        skip();
        if (src[i] === ']') { i++; return arr; }
        arr.push(value());
        skip();
        if (src[i] === ',') i++;
        else if (src[i] !== ']') fail('清單格式不正確');
      }
    }
    if (c === '{') {
      i++;
      const obj = {};
      for (;;) {
        skip();
        if (src[i] === '}') { i++; return obj; }
        let key;
        if (src[i] === "'" || src[i] === '"') key = str();
        else { const m = /^[\w$\u4e00-\u9fff]+/.exec(src.slice(i, i + 60)); if (!m) fail('欄位名稱不正確'); key = m[0]; i += key.length; }
        skip();
        if (src[i] !== ':') fail('欄位缺少冒號');
        i++;
        const v = value();
        if (key !== '__proto__') obj[key] = v;
        skip();
        if (src[i] === ',') i++;
        else if (src[i] !== '}') fail('物件格式不正確');
      }
    }
    const m = /^(true|false|null|-?\d+(\.\d+)?)/.exec(src.slice(i, i + 30));
    if (!m) fail(`無法辨識「${src.slice(i, i + 12)}」`);
    i += m[0].length;
    return JSON.parse(m[0]);
  };
  return value();
}

function readVar(html, name) {
  const at = html.indexOf(`var ${name} =`);
  if (at < 0) throw new Error(`手冊裡找不到 ${name}`);
  return parseLiteral(html, html.indexOf('=', at) + 1);
}

const VARIANT = /^(自訂規則下|特殊規則下|部分規則中|部分規則下|削弱前的規則中)[：:，,]?\s*/;
const CAMP_KEYS = ['wolf', 'god', 'villager', 'variable', 'third'];

// 把手冊網站整理成工具箱要用的格式
export function parseHandbook(html) {
  const boardsRaw = readVar(html, 'boardsData');
  const rules = readVar(html, 'SPECIAL_RULES');
  const aliases = readVar(html, 'ROLE_ALIASES');
  const extra = readVar(html, 'EXTRA_ROLES');
  const versions = readVar(html, 'ROLE_VERSIONS');
  const categories = readVar(html, 'BOARD_CATEGORIES').filter((c) => c !== '全部');

  const aliasToRole = {};
  Object.entries(aliases).forEach(([role, list]) => (list || []).forEach((a) => { aliasToRole[a] = role; }));
  const canon = (n) => aliasToRole[n] || n;

  const roles = {};
  const addRole = (name, camp) => {
    if (!roles[name]) roles[name] = { camp, text: '', notes: [], variants: [], aliases: aliases[name] || [], versions: versions[name] || [], rules: [] };
    return roles[name];
  };
  const boards = boardsRaw.map((b) => {
    const config = {};
    CAMP_KEYS.forEach((k) => {
      const list = (b.config || {})[k] || [];
      if (list.length) config[k] = list;
      list.forEach(([name]) => addRole(canon(name), k));
    });
    return {
      name: b.name,
      category: [].concat(b.category || []),
      players: b.players || 12,
      notices: b.notices || [],
      night: b.night || [],
      aliases: b.aliases || [],
      config
    };
  });
  extra.forEach((x) => {
    if (roles[x.name]) return;
    const r = addRole(x.name, x.camp || 'villager');
    r.text = x.text || '';
    r.notes = x.notes || [];
  });
  boardsRaw.forEach((b) => (b.skills || []).forEach((s) => {
    const r = roles[canon(s.role)];
    if (r && !r.text) { r.text = s.text || ''; r.notes = s.notes || []; }
  }));
  rules.forEach((s) => { if (roles[s.role] && s.text) roles[s.role].rules.push({ with: s.with || [], text: s.text }); });
  Object.values(roles).forEach((r) => {
    const keep = [];
    r.notes.forEach((n) => {
      if (VARIANT.test(n)) r.variants.push(n.replace(VARIANT, (_, p) => `${p}，`));
      else keep.push(n);
    });
    r.notes = keep;
  });
  if (boards.length < 10 || Object.keys(roles).length < 10) throw new Error('手冊資料不完整');
  return { categories, boards, roles, aliasToRole };
}
