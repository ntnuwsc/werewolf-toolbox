import { CAMP, campOf } from './handbook';
import { campAt, countExtra, extraText, seatsOf } from './game';
import { WINNER } from './report';
import { FONT, toBlob } from './image';

// 表格復盤。資料和文字版相同（g.log、g.votes、g.out），只是換個排法。
// 一張表：{ title, note, widths, head, rows }；格子是文字，或 { t, sub, camp, hit, span, left, dim }。null 代表和上一列合併
const CAUSE = { wolf: '狼刀', poison: '毒', dream: '夢遊', hunt: '狩獵', charm: '殉情', follow: '跟隨出局', bounce: '反彈', hood: '代替小紅帽', stalk: '暗殺', exile: '放逐', explode: '自爆', shoot: '被開槍帶走', duel: '決鬥' };
const SPLIT = 4; // 一張表最多放幾輪、幾夜，再多就拆開，手機才不用左右滑
const chunk = (list) => Array.from({ length: Math.ceil(list.length / SPLIT) }, (_, i) => list.slice(i * SPLIT, (i + 1) * SPLIT));
const dash = { t: '—', dim: true };
const short = (text) => text.replace(/ ?(\d+) ?號/g, ' $1').replace(/號/g, '').trim();

// 白天的紀錄歸到哪一項
const KIND = [
  [/^公布死訊：/, '死訊'], [/警徽|警長|^上警/, '警長'], [/^放逐：|被放逐|放逐投票|免疫放逐/, '放逐'], [/自爆/, '自爆'], [/開槍/, '開槍'], [/決鬥/, '決鬥'], [/殉情/, '殉情'],
  [/跟隨出局/, '跟隨'], [/覺醒孤獨少女(轉變|繼承)/, '變化'], [/被禁言/, '禁言'], [/^(\d+ 號、?)+出局/, '出局'], [/恢復存活/, '更正']
];

export function buildTable(g) {
  const seats = seatsOf(g);
  const name = (s) => g.roles[s] || '';
  const who = (text) => text.replace(/(\d+) 號(?!騎士|覺醒孤獨少女)/g, (m, s) => `${m}${name(s)}`);
  const head = { board: g.board || '自訂配置', line: `${new Date(g.startedAt || Date.now()).toLocaleDateString('zh-TW')}・${WINNER[g.result.winner]}${g.result.reason ? `（${g.result.reason}）` : ''}${g.host ? `・法官 ${g.host}` : ''}` };

  // 1. 每個座位：身分、每一輪放逐票投給誰、怎麼出局
  const rounds = g.votes.filter((v) => v.type === 'exile');
  const roleCell = (s) => {
    const camp = campAt(g, s);
    const changed = camp && camp !== campOf(g.roles[s]) ? `最後是${CAMP[camp].short}` : '';
    return { t: name(s), camp, sub: [g.names[s], changed].filter(Boolean).join('・') };
  };
  const seatCell = (s) => ({ t: String(s), sub: g.sheriffSeat === s ? '警長' : '' });
  const ballot = (v, s) => {
    const r = v.records.find((x) => x.voters.some((y) => y.seat === s));
    return r ? { t: String(r.target), hit: campAt(g, r.target) === 'wolf' } : v.abstains.includes(s) ? { t: '未投', dim: true } : dash;
  };
  const gone = (s) => { const o = g.out[s]; return o ? `第${o.day}${o.phase === 'night' ? '夜' : '天'}\n${CAUSE[o.cause] || '出局'}` : { t: '存活', dim: true }; };
  const label = (v) => `第${v.day}天${v.isPk ? '\nPK' : ''}`;
  const parts = rounds.length ? chunk(rounds) : [[]];
  const people = parts.map((part, i) => {
    const last = i === parts.length - 1;
    const end = last ? 25 : 0;
    const w = part.length ? (100 - 11 - 23 - end) / part.length : 0;
    return { title: i ? '放逐票（續）' : rounds.length ? '身分和放逐票' : '身分', note: !i && rounds.length ? '數字是投給幾號，有底色的是投中狼人' : '', widths: [11, part.length ? 23 : 64, ...part.map(() => w), ...(last ? [end] : [])],
      head: ['號碼', '身分', ...part.map(label), ...(last ? ['出局'] : [])],
      rows: seats.map((s) => [seatCell(s), roleCell(s), ...part.map((v) => ballot(v, s)), ...(last ? [gone(s)] : [])]) };
  });

  // 2. 白天的經過：死訊、警長、放逐、開槍、自爆等，照發生順序
  const events = [
    ...g.log.filter((e) => e.phase !== 'night').map((e) => {
      const kind = KIND.find(([re]) => re.test(e.text))?.[1] || '備註';
      const text = e.text.replace(/^(公布死訊|放逐|上警)：/, (m, k) => (k === '上警' ? m : ''));
      return { n: e.n, day: e.day, kind, text: ['警長', '備註', '更正'].includes(kind) ? text : who(text) };
    }),
    ...g.votes.map((v) => ({ n: v.n, day: v.day, kind: v.type === 'exile' ? '放逐' : '警長', text: `${v.isPk ? 'PK 投票：' : '投票：'}${v.call ? `警長歸票 ${v.call} 號；` : ''}${v.records.map((r) => `${r.target} 號 ${r.totalScore} 票`).join('、') || '沒有人得票'}` })),
    ...[...new Set((g.extra || []).map((x) => x.day))].map((day) => ({ n: Infinity, day, kind: '加時', text: extraText(countExtra(g.extra.filter((x) => x.day === day))) }))
  ].sort((a, b) => a.day - b.day || (a.n > b.n ? 1 : a.n < b.n ? -1 : 0));
  const lines = []; // 同一天連續同一項的，合成一格
  events.forEach((e) => { const p = lines.at(-1); if (p && p.day === e.day && p.kind === e.kind) p.text += `\n${e.text}`; else lines.push({ ...e }); });
  const days = lines.length ? [{ title: '白天的經過', note: '', widths: [17, 15, 68], head: ['天數', '項目', '內容'],
    rows: lines.map((e, i) => [lines[i - 1]?.day === e.day ? null : { t: `第${e.day}天`, span: lines.filter((x) => x.day === e.day).length }, e.kind, { t: e.text, left: true }]) }] : [];

  // 3. 夜晚行動：一列一個角色，一欄一夜
  const count = Math.max(0, ...g.log.map((e) => e.day));
  const nights = Array.from({ length: count }, (_, i) => i + 1);
  const acts = {};
  g.log.filter((e) => e.phase === 'night').forEach((e) => {
    const [, actor, act] = /^([^：]+)：(.+)$/.exec(e.text) || [null, '其他', e.text];
    const seen = /^查驗 (.+) 號$/.exec(act);
    const text = seen ? `查驗 ${seen[1].split('、').map((s) => `${s} ${name(s)}`).join('、')}` : short(act);
    acts[actor] ||= {};
    acts[actor][e.day] = acts[actor][e.day] ? `${acts[actor][e.day]}、${text}` : text;
  });
  const fell = (d) => seats.filter((s) => g.out[s]?.day === d && g.out[s].phase === 'night').join('、');
  const night = chunk(nights).map((part, i) => ({ title: i ? '夜晚行動（續）' : '夜晚行動', note: '', night: true, widths: [24, ...part.map(() => 76 / part.length)], head: ['角色', ...part.map((d) => `第${d}夜`)],
    rows: [...Object.entries(acts).filter(([, v]) => part.some((d) => v[d])).map(([actor, v]) => [{ t: actor, camp: campOf(actor.replace(/（.*）/, '')) }, ...part.map((d) => v[d] || dash)]),
      ['出局', ...part.map((d) => fell(d) || '平安夜')]] }));
  return { ...head, tables: [...people, ...days, ...night] };
}

const cell = (c) => (c && typeof c === 'object' ? c : { t: c });
export const cellOf = cell;
// 貼進試算表用：一格一個 Tab，合併的格子重複寫一次
export function tableText(data, withNight = true) {
  const one = (c) => [cell(c).t, cell(c).sub && `（${cell(c).sub}）`].filter(Boolean).join('').replace(/[\t\n]+/g, cell(c).left ? '；' : ' ');
  return [`${data.board}\n${data.line}`, ...data.tables.filter((t) => withNight || !t.night).map((t) => {
    let above = [];
    return [t.title, t.head.map(one).join('\t'), ...t.rows.map((r) => { above = r.map((c, i) => (c === null ? above[i] : one(c))); return above.join('\t'); })].join('\n');
  })].join('\n\n');
}

// 畫成圖片：顏色用目前的主題
export function tableImage(data, withNight = true) {
  const W = 1080; const P = 48; const IN = W - P * 2; const LH = 38;
  const css = getComputedStyle(document.documentElement);
  const tone = (v) => { const m = /var\((--[\w-]+)\)/.exec(v); return m ? css.getPropertyValue(m[1]).trim() : v; };
  const C = Object.fromEntries(['bg-primary', 'bg-card', 'border-color', 'text-main', 'text-muted', 'ok'].map((k) => [k, css.getPropertyValue(`--${k}`).trim()]));
  const c = document.createElement('canvas'); const x = c.getContext('2d');
  const font = (size, bold) => { x.font = `${bold ? 700 : 400} ${size}px ${FONT}`; };
  const wrap = (text, w) => String(text).split('\n').flatMap((p) => {
    const out = []; let line = '';
    for (const ch of p) { if (line && x.measureText(line + ch).width > w && !'、，。；：）'.includes(ch)) { out.push(line); line = ch.trim(); } else line += ch; }
    return [...out, line];
  });
  // 先算每列多高，再畫
  const plan = data.tables.filter((t) => withNight || !t.night).map((t) => {
    const ws = t.widths.map((w) => (w / 100) * IN);
    const cells = (r, bold) => r.map((v, i) => { if (v === null) return null; const d = cell(v); font(29, bold || d.camp); const main = wrap(d.t, ws[i] - 16); font(23); return { ...d, main, more: d.sub ? wrap(d.sub, ws[i] - 12) : [] }; });
    const high = (r) => Math.max(...r.map((d) => (d && !d.span ? d.main.length * LH + d.more.length * 30 : LH))) + 22;
    const rows = [cells(t.head, true), ...t.rows.map((r) => cells(r))];
    return { ...t, ws, rows, hs: rows.map(high) };
  });
  c.width = W;
  c.height = Math.min(16000, 190 + plan.reduce((s, t) => s + 62 + (t.note ? 36 : 0) + t.hs.reduce((a, b) => a + b, 0) + 40, 0) + 60);
  const write = (t, px, py, size, color, bold, align) => { font(size, bold); x.fillStyle = color; x.textAlign = align; x.textBaseline = 'middle'; x.fillText(t, px, py); };
  x.fillStyle = C['bg-primary']; x.fillRect(0, 0, W, c.height);
  write(data.board, P, 76, 52, C['text-main'], true, 'left');
  write(data.line, P, 134, 29, C['text-muted'], false, 'left');
  let y = 180;
  plan.forEach((t) => {
    write(t.title, P, y + 30, 34, C['text-main'], true, 'left'); y += 62;
    if (t.note) { write(t.note, P, y + 8, 25, C['text-muted'], false, 'left'); y += 36; }
    const top = y; const total = t.hs.reduce((a, b) => a + b, 0);
    x.fillStyle = C['bg-card']; x.fillRect(P, top, IN, total);
    t.rows.forEach((r, k) => {
      let px = P;
      r.forEach((d, i) => {
        const w = t.ws[i];
        if (d) {
          const h = d.span ? t.hs.slice(k, k + d.span).reduce((a, b) => a + b, 0) : t.hs[k];
          if (d.hit) { x.globalAlpha = 0.2; x.fillStyle = C.ok; x.fillRect(px, y, w, h); x.globalAlpha = 1; }
          const body = d.main.length * LH + d.more.length * 30;
          let ty = y + (h - body) / 2 + LH / 2;
          const color = !k || d.dim ? C['text-muted'] : d.camp ? tone(CAMP[d.camp].color) : d.hit ? C.ok : C['text-main'];
          const [ax, al] = d.left ? [px + 14, 'left'] : [px + w / 2, 'center'];
          d.main.forEach((l) => { write(l, ax, ty, 29, color, !k || Boolean(d.camp) || d.hit, al); ty += LH; });
          d.more.forEach((l) => { write(l, ax, ty - 4, 23, C['text-muted'], false, al); ty += 30; });
          x.strokeStyle = C['border-color']; x.lineWidth = 2; x.strokeRect(px, y, w, h);
        }
        px += w;
      });
      y += t.hs[k];
    });
    y += 40;
  });
  write('師大狼人殺社・狼人殺工具箱', W / 2, c.height - 40, 25, C['text-muted'], false, 'center');
  return toBlob(c);
}
