import { useState } from 'react';
import { Search } from 'lucide-react';
import { CAMP, CAMP_ORDER, campOf, canonRole, useHandbook } from '../lib/handbook';
import { VAGUE } from '../lib/notes';
import { plain } from '../lib/shorthand';

// free：可以直接用手冊沒有的名稱（個人戰績用）
// 選身分：模糊身分、本局版型的角色，或用陣營選單與搜尋找手冊全部角色
export default function RolePicker({ value, boardRoles, custom, onPick, vague = true, free = false }) {
  const book = useHandbook();
  const mine = [...new Set(boardRoles)];
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(!mine.length);
  const [camp, setCamp] = useState('wolf');
  const q = query.trim();
  const every = Object.keys(book.roles);
  const list = q ? every.filter((r) => r.includes(q) || book.roles[r].aliases.some((a) => a.includes(q)))
    : all || !mine.length ? every.filter((r) => campOf(r) === camp) : mine;
  // 本局用別名時（例如天眼），搜尋到正式名稱也換回本局的叫法
  const local = (r) => mine.find((m) => canonRole(m) === r) || r;
  const Chip = (r, color) => <button key={r} type="button" aria-pressed={value === r} className={`chip ${value === r ? 'on' : ''}`} style={{ color }} onClick={() => onPick(value === r ? null : r)}>{r}</button>;
  return (
    <div className="stack">
      {vague && <div className="row wrap" style={{ gap: '.35rem' }}>{VAGUE.map(([r, color]) => Chip(r, color))}</div>}
      <label className="row field" style={{ padding: '0 .8rem' }}><Search size={16} className="muted" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜尋角色（也可以打別名）" style={{ flex: 1, minWidth: 0, border: 'none', background: 'transparent', outline: 'none', minHeight: 42 }} /></label>
      {!q && (all || !mine.length) && <div className="row wrap" style={{ gap: '.35rem' }}>{CAMP_ORDER.map((c) => <button key={c} type="button" className={`btn sm grow ${camp === c ? 'on' : ''}`} style={{ padding: '.3rem .2rem' }} onClick={() => setCamp(c)}>{CAMP[c].short}</button>)}</div>}
      <div className="row wrap" style={{ gap: '.35rem', maxHeight: 168, overflowY: 'auto' }}>
        {list.map((r) => { const name = q ? local(r) : r; return Chip(name, CAMP[campOf(name, custom)].color); })}
        {free && plain(q) && !book.roles[plain(q)] && <button type="button" className="chip" onClick={() => onPick(plain(q))}>就記「{plain(q)}」</button>}
        {!free && !list.length && <span className="muted small">找不到「{q}」</span>}
      </div>
      {!q && mine.length > 0 && <button type="button" className="btn sm" onClick={() => setAll(!all)}>{all ? '只看這個版型的角色' : `看全部 ${every.length} 個角色`}</button>}
    </div>
  );
}
