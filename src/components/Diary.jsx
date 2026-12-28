import { useState } from 'react';
import { BookMarked, Copy, Trash2, Trophy } from 'lucide-react';
import { Modal } from './ui';
import { ask, say, set, useStore } from '../lib/store';
import { newGame, seatsOf } from '../lib/game';
import { diaryStats, keepNotes } from '../lib/diary';
import { go } from '../lib/route';

const RESULT = (w) => (w === null ? '沒有記輸贏' : w ? '贏' : '輸');

// 一局結束：選自己是幾號、輸贏，筆記收進過往筆記
export function FinishNotes({ g, data, onMe, onClose }) {
  const [win, setWin] = useState(null);
  const role = data.me && data.seats[data.me]?.role;
  return (
    <Modal title="這一局打完了" icon={<Trophy size={20} />} onClose={onClose}
      footer={<button type="button" className="btn primary" onClick={() => { keepNotes(win); newGame(); say('已收進過往筆記'); onClose(); }}>收進過往筆記，開新的一局</button>}>
      <span className="bold">我是幾號</span>
      <div className="row wrap" style={{ gap: '.4rem' }}>{seatsOf(g).map((s) => <button key={s} type="button" aria-pressed={data.me === s} aria-label={`我是 ${s} 號`} className={`chip seat-chip ${data.me === s ? 'on' : ''}`} onClick={() => onMe(data.me === s ? null : s)}>{s}</button>)}</div>
      {data.me && <p className="small muted">{role ? `身分：${role}` : `還沒填 ${data.me} 號的身分，可以先關閉，在筆記填好再回來。`}</p>}
      <span className="bold">結果</span>
      <div className="row">{[[true, '贏'], [false, '輸'], [null, '不記']].map(([v, l]) => <button key={l} type="button" aria-pressed={win === v} className={`btn grow ${win === v ? 'on' : ''}`} onClick={() => setWin(v)}>{l}</button>)}</div>
      <p className="muted small">只存在這支手機，不會送到社團試算表。</p>
    </Modal>
  );
}

export default function Diary({ open }) {
  const diary = useStore('diary');
  const item = diary.find((d) => d.id === open);
  const day = (t) => new Date(t).toLocaleDateString('zh-TW');
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); say('已複製'); } catch { say('這個瀏覽器不能自動複製'); } };
  if (item) return (
    <section className="card stack">
      <div className="row between"><h2>{item.board || '未選版型'}</h2><button type="button" className="btn sm" onClick={() => go('notes', 'diary')}>回到清單</button></div>
      <p className="small muted">{day(item.at)}・{item.me ? `我是 ${item.me} 號${item.role ? `（${item.role}）` : ''}` : '沒有記我是幾號'}・{RESULT(item.win)}</p>
      <div className="row">{[[true, '贏'], [false, '輸'], [null, '不記']].map(([v, l]) => <button key={l} type="button" aria-pressed={item.win === v} className={`btn sm grow ${item.win === v ? 'on' : ''}`} onClick={() => set({ diary: diary.map((d) => (d === item ? { ...d, win: v } : d)) })}>{l}</button>)}</div>
      <button type="button" className="btn" onClick={() => copy(item.text)}><Copy size={16} />複製筆記</button>
      <div className="inset report" tabIndex={0}>{item.text}</div>
      <button type="button" className="btn sm danger" onClick={async () => { if (await ask('刪除這份筆記和這局戰績？')) { set({ diary: diary.filter((d) => d !== item) }); go('notes', 'diary'); } }}><Trash2 size={15} />刪除</button>
    </section>
  );
  return (
    <section className="card stack">
      <div className="row between"><h2 className="row"><BookMarked size={18} />個人戰績</h2><button type="button" className="btn sm" onClick={() => go('notes')}>回到這一局</button></div>
      {diary.length > 0 && <div className="row wrap">{diaryStats(diary).map(([l, r]) => <span key={l} className="inset stat"><small>{l}</small><b>{r.total ? `${Math.round((r.win / r.total) * 100)}%` : '—'}</b><small>{r.win} 勝 {r.total - r.win} 敗</small></span>)}</div>}
      {diary.map((d) => <button key={d.id} type="button" className="list-btn" onClick={() => go('notes', d.id)}><span>{d.board || '未選版型'}<br /><small>{day(d.at)}{d.me ? `・${d.me} 號` : ''}{d.role ? ` ${d.role}` : ''}</small></span><small className={d.win === null ? '' : d.win ? 'ok' : 'danger'}>{RESULT(d.win)}</small></button>)}
      {!diary.length && <p className="muted small">打完一局後，在筆記按「這一局打完了」，筆記和輸贏就會留在這裡。</p>}
    </section>
  );
}
