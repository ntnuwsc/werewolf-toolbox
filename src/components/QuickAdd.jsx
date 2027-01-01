import { useMemo, useState } from 'react';
import { PenLine } from 'lucide-react';
import { Modal } from './ui';
import GameForm, { Clash } from './GameForm';
import { say, useStore } from '../lib/store';
import { addGames, lineOf, needsCamp, sameGame, side, SIDES } from '../lib/diary';
import { clash, isoDay, learn, readLine } from '../lib/shorthand';

const BLANK = () => ({ date: isoDay(), board: '', role: '', camp: null, win: null, me: null, first: null, sheriff: null, votes: null, hits: null, note: '' });
// 只取文字裡有寫到的欄位，沒寫到的保留使用者點選的
const pickOf = (r) => Object.fromEntries(['date', 'board', 'role', 'win', 'me', 'camp', 'note'].filter((k) => r[k] !== null && r[k] !== undefined && r[k] !== '').map((k) => [k, r[k]]));

function Doubt({ row, onPick }) {
  return (
    <>
      {[['boards', 'board', row.boardWord, '版型'], ['roles', 'role', row.roleWord, '身分']].map(([list, key, word, label]) => row[list].length > 0 && !row.fixed?.[key] && (
        <div key={key} className="stack" style={{ gap: '.35rem' }}><span className="small warn bold">{key === 'board' && clash(row.boards[0], row.role) ? `${row.boards[0]}裡沒有「${row.role}」。「${word}」是哪個版型？（身分打錯就先選版型，再改身分）` : `「${word}」是哪個${label}？`}</span>
          <div className="row wrap" style={{ gap: '.35rem' }}>{row[list].slice(0, 12).map((n) => <button key={n} type="button" className="chip" onClick={() => onPick(key, n)}>{n}</button>)}<button type="button" className="chip" onClick={() => onPick(key, word)}>都不是，就記「{word}」</button></div></div>
      ))}
      {row.near?.length > 0 && !row.fixed?.board && <div className="row wrap" style={{ gap: '.35rem' }}><span className="small muted">「{row.boardWord}」認成{row.board}。不對的話：</span>{row.near.map((n) => <button key={n} type="button" className="chip" onClick={() => onPick('board', n)}>{n}</button>)}</div>}
    </>
  );
}

// 記一局：上面打一行字，下面的欄位會跟著填好；也可以只用點的。貼上很多行就一次加入很多局
export default function QuickAdd({ onClose }) {
  const diary = useStore('diary');
  const [text, setText] = useState('');
  const [typed, setTyped] = useState({}); // 從文字讀到的
  const [manual, setManual] = useState({}); // 在欄位點選的
  const draft = { ...BLANK(), ...manual, ...typed };
  const [fixed, setFixed] = useState({}); // { 那一行的文字: { board, role } }：有好幾個可能時使用者選的
  const [skip, setSkip] = useState(true);
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const rows = useMemo(() => lines.map((l) => { const r = readLine(l); return { ...r, ...fixed[l], line: l, fixed: fixed[l] }; }), [text, fixed]); // eslint-disable-line react-hooks/exhaustive-deps
  const many = rows.length > 1;
  const open = (r) => (r.boards.length && !r.fixed?.board) || (r.roles.length && !r.fixed?.role);
  const change = (value) => {
    setText(value);
    const all = value.split('\n').filter((l) => l.trim());
    const next = all.length === 1 ? { ...pickOf(readLine(all[0])), ...fixed[all[0].trim()] } : {};
    if (next.role !== typed.role) setManual({ ...manual, camp: null }); // 換了身分，之前選的陣營就不算
    setTyped(next);
  };
  // 欄位改過的以欄位為準，直到再改文字
  const edit = (next) => {
    const keys = Object.keys(next).filter((k) => next[k] !== draft[k]);
    if (keys.includes('board') && rows[0]?.boardWord) learn(rows[0].boardWord, next.board); // 簡稱認錯時，改過就記住新的
    setManual({ ...manual, ...Object.fromEntries(keys.map((k) => [k, next[k]])) });
    setTyped(Object.fromEntries(Object.entries(typed).filter(([k]) => !keys.includes(k))));
  };
  const choose = (row, key, name) => {
    if (key === 'board') learn(row.boardWord, name);
    const next = { ...fixed[row.line], [key]: name };
    setFixed({ ...fixed, [row.line]: next });
    if (!many) setTyped({ ...typed, [key]: name });
  };
  const asGame = (r) => ({ ...BLANK(), ...pickOf(r) });
  const dup = rows.filter((r) => diary.some((d) => sameGame(d, asGame(r))));
  const list = many ? rows.filter((r) => !(skip && dup.includes(r))) : [];
  const waiting = many ? list.filter(open).length : 0;
  const ready = many ? list.length > 0 && !waiting : (draft.board || draft.role) && !rows.some((r) => (r.boards.length && !r.fixed?.board && draft.board === r.boardWord) || (r.roles.length && !r.fixed?.role && draft.role === r.roleWord));
  const save = () => { addGames(many ? list.map(asGame) : [draft]); say(many ? `已加入 ${list.length} 局` : `已記下：${lineOf(draft)}`); onClose(); };
  return (
    <Modal title="記一局" icon={<PenLine size={19} />} onClose={onClose}
      footer={<button type="button" className="btn primary" disabled={!ready} onClick={save}>{many ? (waiting ? `還有 ${waiting} 局要選` : `加入 ${list.length} 局`) : '記下來'}</button>}>
      <label className="stack" style={{ gap: '.35rem' }}><span className="bold">打一行就好</span>
        <textarea className="field" rows={Math.min(6, Math.max(1, text.split('\n').length))} style={{ resize: 'none' }} placeholder="1/1 機通 機械狼 敗 學女巫" value={text} onChange={(e) => change(e.target.value)} />
        <span className="muted small">日期、版型、身分、勝敗，後面可以加備註。例如：<br />1/1 機通 機械狼 敗 學女巫<br />1/1 迷霧裝甲 裝甲女巫 敗<br />可以打簡稱，沒寫日期就是今天。貼上很多行可以一次加入。</span></label>
      {!many && rows[0] && <Doubt row={rows[0]} onPick={(k, n) => choose(rows[0], k, n)} />}
      {!many && rows[0]?.warn.filter((w) => w.includes('「')).map((w) => <p key={w} className={`small ${w.startsWith('「') ? 'muted' : 'warn'}`}>{w}</p>)}
      {!many && <GameForm value={draft} onChange={edit} />}
      {!many && diary.some((d) => sameGame(d, draft)) && <p className="small warn">已經有一局一樣的記錄，確定是另一局再記。</p>}
      {many && dup.length > 0 && <label className="check small"><input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} />略過 {dup.length} 局已經記過的</label>}
      {many && list.map((r, i) => <div key={i} className="inset stack" style={{ gap: '.35rem' }}><b>{lineOf(asGame(r))}</b>{r.note && <small className="muted">備註：{r.note}</small>}<Doubt row={r} onPick={(k, n) => choose(r, k, n)} />
        {!open(r) && <Clash board={r.board} role={r.role} onBoard={(b) => choose(r, 'board', b)} />}
        {!open(r) && needsCamp(r.role) && !side(asGame(r)) && <><span className="small warn bold">{r.role ? `「${r.role}」是哪個陣營？` : '沒寫身分，是哪個陣營？'}</span><div className="row wrap" style={{ gap: '.35rem' }}>{Object.entries(SIDES).map(([k, l]) => <button key={k} type="button" className="chip" onClick={() => choose(r, 'camp', k)}>{l}</button>)}</div></>}{r.warn.length > 0 && <small className="muted">{r.warn.join('；')}</small>}</div>)}
    </Modal>
  );
}
