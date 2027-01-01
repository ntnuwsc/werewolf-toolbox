import { percent, RESULT } from './diary';
import { roleColor } from './notes';
import { FONT, toBlob } from './image';

// 戰績圖。數字全部來自 diaryStats，顏色用目前的主題
export function diaryImage(s, title) {
  const W = 1080; const P = 64; const IN = W - P * 2;
  const css = getComputedStyle(document.documentElement);
  const tone = (v) => { const m = /var\((--[\w-]+)\)/.exec(v); return m ? css.getPropertyValue(m[1]).trim() : v; };
  const C = Object.fromEntries(['bg-primary', 'bg-card', 'border-color', 'text-main', 'text-muted', 'accent-text', 'ok', 'danger'].map((k) => [k, css.getPropertyValue(`--${k}`).trim()]));
  const roles = s.roles.slice(0, 5); const boards = s.boards.slice(0, 5);
  const block = (rows) => (rows.length ? 84 + rows.length * 66 + 26 : 0);
  const H = 196 + 300 + (s.sides.length ? 196 : 0) + (s.recent.length ? 190 : 0) + block(roles) + block(boards) + 96;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const text = (t, px, py, size, color, { bold = false, align = 'left', max } = {}) => {
    x.font = `${bold ? 700 : 400} ${size}px ${FONT}`; x.fillStyle = color; x.textAlign = align; x.textBaseline = 'middle';
    let out = t;
    if (max) while (out.length > 1 && x.measureText(out).width > max) out = `${out.replace(/…$/, '').slice(0, -1)}…`;
    x.fillText(out, px, py);
  };
  const box = (bx, by, w, h, fill, r = 22) => { x.beginPath(); x.roundRect(bx, by, w, h, r); x.fillStyle = fill; x.fill(); };
  x.fillStyle = C['bg-primary']; x.fillRect(0, 0, W, H);
  text('我的狼人殺戰績', P, 86, 60, C['text-main'], { bold: true });
  text(title, P, 150, 32, C['text-muted'], { max: IN });
  let y = 196;
  box(P, y, IN, 270, C['bg-card']);
  text(percent(s.all), P + 44, y + 140, 160, C['accent-text'], { bold: true });
  text(`${s.all.total} 局`, W - P - 44, y + 78, 50, C['text-main'], { bold: true, align: 'right' });
  text(`${s.all.win} 勝 ${s.all.total - s.all.win} 敗`, W - P - 44, y + 142, 38, C['text-muted'], { align: 'right' });
  if (s.best > 1) text(`最長 ${s.best} 連勝`, W - P - 44, y + 200, 38, C['text-muted'], { align: 'right' });
  y += 300;
  if (s.sides.length) {
    const w = (IN - 20 * (s.sides.length - 1)) / s.sides.length;
    s.sides.forEach((d, i) => { const bx = P + i * (w + 20); box(bx, y, w, 166, C['bg-card']); const mid = bx + w / 2;
      text(d.name, mid, y + 34, 30, C['text-muted'], { align: 'center' }); text(percent(d), mid, y + 86, 58, C['text-main'], { bold: true, align: 'center' }); text(`${d.win} 勝 ${d.total - d.win} 敗`, mid, y + 136, 28, C['text-muted'], { align: 'center' }); });
    y += 196;
  }
  if (s.recent.length) {
    text(`最近 ${s.recent.length} 局（左邊最新）`, P, y + 30, 36, C['text-main'], { bold: true });
    const w = (IN - 12 * 9) / 10;
    s.recent.forEach((d, i) => { const bx = P + i * (w + 12); box(bx, y + 66, w, 84, C['bg-card'], 16); text(RESULT(d.win), bx + w / 2, y + 110, 38, d.win ? C.ok : C.danger, { bold: true, align: 'center' }); });
    y += 190;
  }
  [['最常玩的身分', roles, (n) => tone(roleColor(n))], ['最常玩的版型', boards, () => C['text-main']]].forEach(([name, rows, color]) => {
    if (!rows.length) return;
    text(name, P, y + 34, 36, C['text-main'], { bold: true });
    rows.forEach((r, i) => {
      const cy = y + 84 + i * 66 + 24; const left = P + 330; const w = IN - 330 - 250;
      text(r.name, P, cy, 32, color(r.name), { bold: true, max: 310 });
      box(left, cy - 10, w, 20, C['border-color'], 10);
      if (r.win) box(left, cy - 10, Math.max(20, w * (r.win / r.total)), 20, C['accent-text'], 10);
      text(percent(r), W - P - 110, cy, 32, C['text-main'], { bold: true, align: 'right' }); text(`${r.win}/${r.total}`, W - P, cy, 28, C['text-muted'], { align: 'right' });
    });
    y += block(rows);
  });
  text('師大狼人殺社・狼人殺工具箱', W / 2, H - 52, 28, C['text-muted'], { align: 'center' });
  return toBlob(c);
}
