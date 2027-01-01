import { plain } from '../lib/shorthand';
import { useState } from 'react';
import { ExternalLink, Minus, Plus, Search, Settings2 } from 'lucide-react';
import { Modal } from './ui';
import { useStore, edit, get, say, set, ask } from '../lib/store';
import { aliveOf, boardOf, canResize, newGame, pickBoard, PHASE, recording, seatsOf, setSeats } from '../lib/game';
import { keepNotes } from '../lib/diary';
import { boardLink, boardRoles, canonRole, handbook, useHandbook } from '../lib/handbook';

// many：可以一次挑好幾個（版型轉盤用），value 是名稱清單
// free：可以直接用手冊沒有的名稱（個人戰績用）
export function BoardPicker({ value, onPick, onClose, many = false, free = false }) {
  const book = useHandbook();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('全部');
  const word = q.trim();
  const hit = (b) => !word || b.name.includes(word) || b.aliases.some((a) => a.includes(word)) || Object.values(b.config).flat().some(([r]) => r.includes(word));
  const found = book.boards.filter(hit);
  const cats = ['全部', ...book.categories.filter((c) => book.boards.some((b) => b.category.includes(c)))];
  const count = (c) => (c === '全部' ? found.length : found.filter((b) => b.category.includes(c)).length);
  const shown = found.filter((b) => cat === '全部' || b.category.includes(cat));
  return (
    <Modal title={many ? '加入轉盤的版型' : '選擇版型'} onClose={onClose} z={150} footer={many && <button type="button" className="btn primary" onClick={onClose}>完成（已選 {value.length} 個）</button>}>
      <label className="row field" style={{ padding: '0 .8rem' }}><Search size={16} className="muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={free ? '搜尋，或打手冊沒有的版型' : '搜尋版型或角色'} aria-label="搜尋版型或角色" style={{ flex: 1, minWidth: 0, border: 'none', background: 'transparent', outline: 'none', minHeight: 42 }} /></label>
      <div className="scroll-x">{cats.map((c) => <button key={c} type="button" aria-pressed={cat === c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c} {count(c)}</button>)}</div>
      {!many && <button type="button" className={`list-btn ${value ? '' : 'on'}`} onClick={() => { onPick(null); onClose(); }}>不選版型<small>角色從手冊全部角色選</small></button>}
      {shown.map((b) => <button key={b.name} type="button" aria-pressed={many ? value.includes(b.name) : value === b.name} className={`list-btn ${(many ? value.includes(b.name) : value === b.name) ? 'on' : ''}`} onClick={() => { onPick(b.name); if (!many) onClose(); }}>{b.name}<small>{b.category.join('、')}・{b.players} 人</small></button>)}
      {free && plain(word) && !book.boards.some((b) => b.name === plain(word)) && <button type="button" className="list-btn" onClick={() => { onPick(plain(word)); onClose(); }}>就記「{plain(word)}」<small>手冊沒有也可以記</small></button>}
      {!free && !shown.length && <p className="muted small">找不到符合的版型</p>}
    </Modal>
  );
}

// 這一局換版型。復盤記錄到一半也可以換：已經填的身分留著，只有今晚的步驟要重新叫
export async function changeBoard(name) {
  const g = get().game;
  if (name === g.board) return;
  const b = handbook().boards.find((x) => x.name === name);
  if (b && b.players !== g.seats && !canResize(g)) { say(`「${name}」是 ${b.players} 人版型，這一局是 ${g.seats} 人，不能更換`); return; }
  if (recording(g)) {
    const cards = b ? boardRoles(b).map(canonRole) : null;
    const odd = cards ? seatsOf(g).filter((s) => g.roles[s] && !cards.includes(canonRole(g.roles[s]))) : [];
    const lost = Object.keys(g.night).length > 0;
    const text = [lost && '今晚已經記的步驟會清掉，要重新叫。', odd.length > 0 && `${odd.map((s) => `${s} 號${g.roles[s]}`).join('、')}不在這個版型裡，換完請到「身分」修改。`].filter(Boolean);
    if (text.length && !await ask(`換成${name ? `「${name}」` : '不選版型'}？${text.join('')}`)) return;
  }
  pickBoard(name);
}

// 人數、版型、名字：四個工具共用同一份
export function GameSettings({ onClose }) {
  const g = useStore('game');
  const { roster } = useStore('sheet');
  const { dim } = useStore('prefs');
  const prefs = useStore('prefs');
  const [picking, setPicking] = useState(false);
  const mode = useStore('mode');
  const over = g.phase === 'over';
  const locked = over || !canResize(g);
  const clear = async () => {
    const text = mode === 'judge' ? '開新的一局？這一局的身分和紀錄都會清空。已經結束的對局會留在「過往復盤」。' : '開新的一局？這一局的筆記會收進「戰績」。';
    if (!await ask(text)) return;
    keepNotes();
    newGame(); onClose();
  };
  return (
    <Modal title="這一局的設定" icon={<Settings2 size={19} />} onClose={onClose}
      footer={<><button type="button" className="btn danger" onClick={clear}>開新的一局</button><button type="button" className="btn primary" onClick={onClose}>完成</button></>}>
      {over ? <p className="warn small bold">這一局已經結束。要改版型，請先在復盤記錄按「復原：結束對局」。</p> : locked && <p className="muted small">已經有人出局，人數不能再改，版型還可以換。</p>}
      <div className="row between"><span className="bold">人數</span>
        <span className="row"><button type="button" className="btn sm" aria-label="減一人" disabled={locked || g.seats <= 4} onClick={() => setSeats(g.seats - 1)}><Minus size={16} /></button><b style={{ minWidth: 44, textAlign: 'center' }}>{g.seats}</b><button type="button" className="btn sm" aria-label="加一人" disabled={locked || g.seats >= 20} onClick={() => setSeats(g.seats + 1)}><Plus size={16} /></button></span></div>
      <div className="stack"><span className="bold">版型</span>
        <button type="button" className="list-btn" disabled={over} onClick={() => setPicking(true)}>{g.board || '不選版型'}<small>更換</small></button>
        {g.board && <a className="small" href={boardLink(g.board)} target="_blank" rel="noreferrer">在手冊看這個版型 <ExternalLink size={12} /></a>}</div>
      <div className="stack"><span className="bold">名字（選填）</span>
        <datalist id="roster">{roster.map((n) => <option key={n} value={n} />)}</datalist>
        <label className="row"><span className="small bold" style={{ width: 46 }}>法官</span><input className="field grow" list="roster" maxLength={16} value={g.host} onChange={(e) => edit((x) => { x.host = e.target.value; })} /></label>
        <div className="grid2">{seatsOf(g).map((s) => <label key={s} className="row"><span className="small bold" style={{ width: 24, textAlign: 'right', flex: 'none' }}>{s}</span><input className="field grow" list="roster" maxLength={16} aria-label={`${s} 號的名字`} value={g.names[s] || ''} onChange={(e) => edit((x) => { x.names[s] = e.target.value; })} /></label>)}</div>
      </div>
      <label className="check small"><input type="checkbox" checked={dim} onChange={(e) => set({ prefs: { ...prefs, dim: e.target.checked } })} />復盤記錄在夜晚自動變暗</label>
      {picking && <BoardPicker value={g.board} onPick={changeBoard} onClose={() => setPicking(false)} />}
    </Modal>
  );
}

export default function GameBar() {
  const g = useStore('game');
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="list-btn" style={{ background: 'var(--bg-card)' }} onClick={() => setOpen(true)} aria-label="這一局的設定">
        <span className="ellipsis">{boardOf(g)?.name || '未選版型'}<small>　{g.seats} 人・存活 {aliveOf(g).length}{recording(g) ? `・${PHASE(g)}` : ''}</small></span><Settings2 size={18} className="muted" style={{ flex: 'none' }} />
      </button>
      {open && <GameSettings onClose={() => setOpen(false)} />}
    </>
  );
}
