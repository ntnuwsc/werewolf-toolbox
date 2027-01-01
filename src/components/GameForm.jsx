import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import RolePicker from './RolePicker';
import { BoardPicker } from './GameBar';
import { boardRoles, canonRole, roleInfo, useHandbook } from '../lib/handbook';
import { roleColor } from '../lib/notes';
import { needsCamp, side, SIDES } from '../lib/diary';
import { boardsWith, clash, isoDay, NOTE } from '../lib/shorthand';

const Choice = ({ label, value, options, onPick }) => (
  <div className="row between"><span className="bold small">{label}</span><span className="row" style={{ gap: '.35rem' }}>{options.map(([v, l]) => <button key={l} type="button" aria-pressed={value === v} aria-label={`${label}：${l}`} className={`btn sm ${value === v ? 'on' : ''}`} onClick={() => onPick(value === v ? null : v)}>{l}</button>)}</span></div>
);
function Count({ label, value, max, onChange }) {
  const n = value || 0;
  return <div className="row between"><span className="bold small">{label}</span><span className="row"><button type="button" className="btn sm" aria-label={`${label}減一`} disabled={n <= 0} onClick={() => onChange(n - 1)}><Minus size={15} /></button><b style={{ minWidth: 28, textAlign: 'center' }}>{value ?? '—'}</b><button type="button" className="btn sm" aria-label={`${label}加一`} disabled={n >= max} onClick={() => onChange(n + 1)}><Plus size={15} /></button></span></div>;
}

// 版型裡沒有這個身分：可能是版型認錯、身分打錯，也可能那天真的有改配置，所以只提醒，不擋
export function Clash({ board, role, onBoard, children }) {
  if (!clash(board, role)) return null;
  const others = boardsWith(canonRole(role), board).slice(0, 3);
  return (
    <div className="alert stack" style={{ gap: '.4rem' }}>
      <span className="small bold">「{board}」裡沒有「{role}」，是不是記錯了？</span>
      <div className="row wrap" style={{ gap: '.35rem' }}>{others.map((b) => <button key={b} type="button" className="chip" onClick={() => onBoard(b)}>版型改成{b}</button>)}{children}</div>
      <span className="small muted">沒記錯就不用改，會照這樣記。</span>
    </div>
  );
}

// 一局戰績的欄位。快速記一局、修改、打完收筆記都用這一份
export default function GameForm({ value: d, onChange, seat = true }) {
  const book = useHandbook();
  const [open, setOpen] = useState(null); // board｜role
  const board = book.boards.find((b) => b.name === d.board);
  const put = (patch) => onChange({ ...d, ...patch });
  return (
    <>
      <div className="grid2" style={{ gridTemplateColumns: 'minmax(0, 1.35fr) minmax(0, 1fr)' }}>
        <label className="stack" style={{ gap: '.3rem' }}><span className="bold small">日期</span><input className="field" type="date" max={isoDay()} value={d.date} onChange={(e) => e.target.value && put({ date: e.target.value })} /></label>
        <div className="stack" style={{ gap: '.3rem' }}><span className="bold small">結果</span><span className="row" style={{ gap: '.35rem' }}>{[[true, '勝'], [false, '敗']].map(([v, l]) => <button key={l} type="button" aria-pressed={d.win === v} className={`btn grow ${d.win === v ? 'on' : ''}`} onClick={() => put({ win: d.win === v ? null : v })}>{l}</button>)}</span></div>
      </div>
      <button type="button" className="list-btn" onClick={() => setOpen('board')} aria-label="選版型"><span className="ellipsis">{d.board || '選版型'}</span><small>版型</small></button>
      <button type="button" className="list-btn" aria-expanded={open === 'role'} aria-label="選身分" onClick={() => setOpen(open === 'role' ? null : 'role')}><span style={{ color: d.role ? roleColor(d.role) : undefined }}>{d.role || '選身分'}</span><small>身分</small></button>
      {open === 'role' && <RolePicker free key={d.board} value={d.role} boardRoles={board ? boardRoles(board) : []} onPick={(r) => { put({ role: r ? (book.roles[canonRole(r)] ? canonRole(r) : r) : '', camp: null }); setOpen(null); }} />}
      {open !== 'role' && <Clash board={d.board} role={d.role} onBoard={(b) => put({ board: b })}><button type="button" className="chip" onClick={() => setOpen('role')}>改身分</button></Clash>}
      {needsCamp(d.role) && (d.role || d.board) && (
        <div className={side(d) ? 'stack' : 'alert stack'} style={{ gap: '.4rem' }}>
          {!side(d) && <span className="small bold">{!d.role ? '沒寫身分也可以，選陣營就能算勝率' : roleInfo(d.role) ? `「${d.role}」的陣營會變，最後是哪一邊？` : `手冊沒有「${d.role}」，選陣營才能算勝率`}</span>}
          <Choice label={roleInfo(d.role) ? '最後的陣營' : '哪個陣營'} value={side(d)} options={Object.entries(SIDES)} onPick={(v) => put({ camp: v })} />
        </div>
      )}
      <label className="stack" style={{ gap: '.3rem' }}><span className="bold small">備註（選填）</span><input className="field" maxLength={NOTE} placeholder={canonRole(d.role) === '機械狼' ? '例如：學到女巫' : canonRole(d.role) === '混血兒' ? '例如：榜樣是 3 號狼人' : '例如：第二天悍跳預言家'} value={d.note || ''} onChange={(e) => put({ note: e.target.value })} /></label>
      <details className="inset"><summary>更多（選填）</summary>
        <div className="stack" style={{ marginTop: '.6rem' }}>
          {seat && <label className="row between"><span className="bold small">我是幾號</span><select className="field" style={{ width: 96 }} value={d.me || ''} onChange={(e) => put({ me: Number(e.target.value) || null })}><option value="">—</option>{Array.from({ length: Math.max(board?.players || 12, d.me || 0) }, (_, i) => <option key={i} value={i + 1}>{i + 1} 號</option>)}</select></label>}
          {!needsCamp(d.role) && <Choice label="後來變成" value={d.camp} options={Object.entries(SIDES)} onPick={(v) => put({ camp: v })} />}
          {!needsCamp(d.role) && <span className="muted small">傀儡、轉化者等換了陣營才要選。</span>}
          <Choice label="首夜出局" value={d.first} options={[[true, '是'], [false, '否']]} onPick={(v) => put({ first: v })} />
          <Choice label="當過警長" value={d.sheriff} options={[[true, '是'], [false, '否']]} onPick={(v) => put({ sheriff: v })} />
          <Count label="投了幾次放逐票" value={d.votes} max={30} onChange={(n) => put({ votes: n || null, hits: n ? Math.min(d.hits || 0, n) : null })} />
          {d.votes > 0 && <Count label="投中狼人幾次" value={d.hits || 0} max={d.votes} onChange={(n) => put({ hits: n })} />}
        </div>
      </details>
      {open === 'board' && <BoardPicker free value={d.board} onPick={(b) => put({ board: b || '' })} onClose={() => setOpen(null)} />}
    </>
  );
}
