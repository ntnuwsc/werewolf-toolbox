import { useState } from 'react';
import { Copy, PenLine, Pencil, Trash2, Trophy } from 'lucide-react';
import { Modal } from './ui';
import GameForm from './GameForm';
import { ask, say, useStore } from '../lib/store';
import { newGame, seatsOf } from '../lib/game';
import { needsCamp, SIDES, draftFromNotes, keepNotes, lineOf, removeGame, saveGame } from '../lib/diary';
import { go } from '../lib/route';

// 一局結束：確認身分和勝敗，筆記一起收進戰績
export function FinishNotes({ g, data, onMe, onClose }) {
  const [draft, setDraft] = useState(() => draftFromNotes(g, data));
  const me = (s) => {
    const next = data.me === s ? null : s;
    onMe(next);
    const { role, votes, hits } = draftFromNotes(g, { ...data, me: next });
    setDraft({ ...draft, me: next, role: role || draft.role, votes, hits });
  };
  return (
    <Modal title="這一局打完了" icon={<Trophy size={20} />} onClose={onClose}
      footer={<button type="button" className="btn primary" onClick={() => { keepNotes(draft); newGame(); say('已收進戰績'); onClose(); }}>收進戰績，開新的一局</button>}>
      <span className="bold">我是幾號</span>
      <div className="row wrap" style={{ gap: '.4rem' }}>{seatsOf(g).map((s) => <button key={s} type="button" aria-pressed={data.me === s} aria-label={`我是 ${s} 號`} className={`chip seat-chip ${data.me === s ? 'on' : ''}`} onClick={() => me(s)}>{s}</button>)}</div>
      <GameForm value={draft} onChange={setDraft} seat={false} />
      <p className="muted small">筆記會一起留著。只存在這支手機，不會送到社團試算表。</p>
    </Modal>
  );
}

// 其中一局：看筆記、修改、刪除
export function DiaryItem({ item }) {
  const [draft, setDraft] = useState(null);
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); say('已複製'); } catch { say('這個瀏覽器不能自動複製'); } };
  const more = [item.camp && !needsCamp(item.role) && `後來變成${SIDES[item.camp]}陣營`, item.me && `我是 ${item.me} 號`, item.first === true && '首夜出局', item.sheriff && '當過警長', item.votes > 0 && `放逐票投 ${item.votes} 次，投中狼人 ${item.hits || 0} 次`].filter(Boolean);
  return (
    <section className="card stack">
      <div className="row between"><h2>{lineOf(item)}</h2><button type="button" className="btn sm" style={{ flex: 'none' }} onClick={() => go('diary')}>回戰績</button></div>
      {item.note && <p className="inset">{item.note}</p>}
      {more.length > 0 && <p className="small muted">{more.join('・')}</p>}
      <button type="button" className="btn" onClick={() => setDraft({ camp: null, first: null, sheriff: null, votes: null, hits: null, note: '', ...item, date: item.date || new Date(item.at).toLocaleDateString('sv') })}><Pencil size={16} />修改</button>
      {item.text && <><div className="inset report" tabIndex={0}>{item.text}</div><button type="button" className="btn" onClick={() => copy(item.text)}><Copy size={16} />複製筆記</button></>}
      <button type="button" className="btn sm danger" onClick={async () => { if (await ask(item.text ? '刪除這局戰績和筆記？' : '刪除這局戰績？')) { removeGame(item.id); go('diary'); } }}><Trash2 size={15} />刪除</button>
      {draft && <Modal title="修改這一局" icon={<PenLine size={19} />} onClose={() => setDraft(null)} footer={<button type="button" className="btn primary" onClick={() => { saveGame(item.id, draft); setDraft(null); say('已修改'); }}>儲存</button>}><GameForm value={draft} onChange={setDraft} /></Modal>}
    </section>
  );
}
