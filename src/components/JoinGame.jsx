import { useMemo, useState } from 'react';
import { Trophy } from 'lucide-react';
import { Modal } from './ui';
import { get, say, useStore } from '../lib/store';
import { addGames, hasNotes, keepNotes, lineOf, sameGame, saveGame, side, SIDES } from '../lib/diary';
import { newGame } from '../lib/game';
import { WINNER } from '../lib/report';
import { decodeGame } from '../lib/share';
import { inApp } from '../lib/carry';
import { NOTE } from '../lib/shorthand';
import { readNotes, roleColor } from '../lib/notes';
import { go } from '../lib/route';

// 掃了上帝的 QR code：選自己的號碼，就把這一局記進戰績
export default function JoinGame({ code }) {
  const diary = useStore('diary');
  const game = useMemo(() => decodeGame(code), [code]);
  const old = game && diary.find((d) => d.id === game.id);
  const mine = useMemo(() => { const g = get().game; const data = readNotes(g.id); return hasNotes(data) && (!g.board || !game?.board || g.board === game.board) ? data : null; }, [game]);
  const [me, setMe] = useState(old?.me || mine?.me || null);
  const [camp, setCamp] = useState(old?.camp || null); // 情侶等只有自己知道的陣營，可以改
  const [note, setNote] = useState(old?.note || '');
  const [keep, setKeep] = useState(Boolean(mine) && get().game.board === game?.board); // 筆記的版型相同才預先勾選
  const close = () => go('diary');
  if (!game) return <Modal title="讀不出這一局" onClose={close} footer={<button type="button" className="btn primary" onClick={close}>知道了</button>}><p>連結可能不完整。請重新掃描上帝手機上的 QR code。</p></Modal>;
  const seat = game.seats[me - 1];
  const draft = seat && { ...seat, date: game.date, board: game.board, note: note.trim(), camp: camp || seat.camp };
  const mySide = draft && side(draft);
  if (draft) draft.win = mySide ? mySide === game.winner : null;
  const twin = draft && !old && diary.some((d) => sameGame(d, draft));
  const save = () => {
    if (old) saveGame(game.id, draft);
    else if (mine && keep) { keepNotes({ ...draft, text: undefined }, game.id); newGame(); }
    else addGames([{ id: game.id, ...draft }]);
    say(old ? '已修改' : `已記下：${lineOf(draft)}`);
    close();
  };
  const out = () => { const u = new URL(window.location.href); u.searchParams.set('openExternalBrowser', '1'); return u.href; };
  const more = draft && [draft.first && '首夜出局', draft.sheriff && '當過警長', draft.votes > 0 && `放逐票投 ${draft.votes} 次，投中狼人 ${draft.hits} 次`].filter(Boolean);
  return (
    <Modal title="記下這一局" icon={<Trophy size={20} />} onClose={close} footer={<button type="button" className="btn primary" disabled={!draft} onClick={save}>{!draft ? '先選你的號碼' : old ? '修改這一局' : '記進我的戰績'}</button>}>
      {inApp() === 'line' && <div className="alert"><span className="small bold">你是在 LINE 裡面打開的，記在這裡，用瀏覽器打開時會看不到。</span><a className="btn sm primary" href={out()}>改用瀏覽器開啟</a></div>}
      <p className="bold">{lineOf({ ...game, role: '', win: null })}・{WINNER[{ wolf: 'wolves' }[game.winner] || game.winner]}</p>
      {old && <p className="small warn">這一局已經記過了，選別的號碼可以修改。</p>}
      <span className="bold">你是幾號？</span>
      <div className="row wrap" style={{ gap: '.4rem' }}>{game.seats.map((s) => <button key={s.me} type="button" aria-pressed={me === s.me} aria-label={`我是 ${s.me} 號`} className={`chip seat-chip ${me === s.me ? 'on' : ''}`} onClick={() => { setMe(s.me); setCamp(null); }}>{s.me}</button>)}</div>
      {draft && (
        <>
          <div className="inset row between"><b style={{ color: roleColor(draft.role), fontSize: '1.2rem' }}>{draft.role}</b><b className={draft.win === null ? 'muted' : draft.win ? 'ok' : 'danger'}>{draft.win === null ? '先選陣營' : draft.win ? '勝' : '敗'}</b></div>
          <div className="row between"><span className="bold small">最後的陣營</span><span className="row" style={{ gap: '.35rem' }}>{Object.entries(SIDES).map(([k, l]) => <button key={k} type="button" aria-pressed={mySide === k} className={`btn sm ${mySide === k ? 'on' : ''}`} onClick={() => setCamp(k)}>{l}</button>)}</span></div>
          {more.length > 0 && <p className="small muted">{more.join('・')}</p>}
          <label className="stack" style={{ gap: '.3rem' }}><span className="bold small">備註（選填）</span><input className="field" maxLength={NOTE} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          {mine && !old && <label className="check small"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />把現在的私人筆記一起收進這一局，並開新的一局</label>}
          {twin && <p className="small warn">你已經記過一局一樣的，確定是另一局再記。</p>}
        </>
      )}
    </Modal>
  );
}
