import { useEffect, useRef, useState } from 'react';
import { ClipboardList, Copy, Image, Plus, Search, X } from 'lucide-react';
import QuickAdd from '../components/QuickAdd';
import BackupLine from '../components/Backup';
import DiaryPicture from '../components/DiaryPicture';
import JoinGame from '../components/JoinGame';
import { BACKUP } from '../lib/env';
import { DiaryItem } from '../components/Diary';
import { ask, get, say, useStore } from '../lib/store';
import { decode, inApp, outside } from '../lib/carry';
import { addGames, sameGame, diaryStats, filterDiary, isMonth, lineOf, monthName, percent, RANGES, RESULT, SIDES } from '../lib/diary';
import { boardLink, useHandbook } from '../lib/handbook';
import { roleColor } from '../lib/notes';
import { go, swap, useRoute } from '../lib/route';

// 場數和勝率的長條。點一下就只看這個身分或版型
function Bars({ title, rows, color, label = (n) => n, onPick }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  return (
    <section className="card stack">
      <h2>{title}</h2>
      {(all ? rows : rows.slice(0, 6)).map((r) => (
        <button key={r.name} type="button" className="bar" onClick={() => onPick(r.name)} aria-label={`只看${label(r.name)}：${r.total} 局，勝率 ${percent(r)}`}>
          <span className="ellipsis" style={{ color: color?.(r.name) }}>{label(r.name)}</span><span className="bar-track"><i style={{ width: `${(r.win / r.total) * 100}%` }} /></span><b>{percent(r)}</b><small>{r.win}/{r.total}</small>
        </button>
      ))}
      {rows.length > 6 && <button type="button" className="btn sm" onClick={() => setAll(!all)}>{all ? '收合' : `看全部 ${rows.length} 個`}</button>}
    </section>
  );
}

// 搜尋框。注音還在組字時不換畫面
function Find({ value, onChange }) {
  const [text, setText] = useState(value);
  const typing = useRef(false);
  useEffect(() => { if (!typing.current) setText(value); }, [value]);
  return (
    <div className="find"><Search size={17} aria-hidden="true" />
      <input className="field" type="search" enterKeyHint="search" aria-label="搜尋紀錄" placeholder="搜尋：版型、身分、備註、日期" value={text}
        onCompositionStart={() => { typing.current = true; }} onCompositionEnd={(e) => { typing.current = false; onChange(e.target.value); }}
        onChange={(e) => { setText(e.target.value); if (!typing.current && !e.nativeEvent.isComposing) onChange(e.target.value); }} /></div>
  );
}

// 從 LINE 用瀏覽器打開時，網址會帶著 LINE 裡面的戰績
async function takeIn(code) {
  go('diary');
  const all = decode(code);
  const list = all.filter((d) => !get().diary.some((x) => sameGame(x, d)));
  if (!all.length) say('帶過來的戰績讀不出來，請改用「複製文字」');
  else if (!list.length) say('帶過來的戰績這裡都有了');
  else if (await ask(`從 LINE 帶過來 ${list.length} 局戰績，要加進這個瀏覽器嗎？`)) { addGames(list); say(`已加入 ${list.length} 局`); }
}
function InApp({ diary }) {
  const app = inApp();
  if (!app) return null;
  const out = outside(diary);
  return (
    <div className="alert stack">
      <span className="small bold">你是在{app === 'line' ? ' LINE ' : '其他程式'}裡面打開的。這裡記的和 Chrome、Safari 是分開的，建議改用瀏覽器記。</span>
      {app === 'line' && <a className="btn sm primary" href={out.href}>用瀏覽器開啟{out.carried ? `，並帶過去 ${out.carried} 局` : ''}</a>}
      {diary.length > 0 && !(app === 'line' && out.carried) && <span className="small">已經記的要先按「複製文字」，到瀏覽器的「記一局」貼上。</span>}
    </div>
  );
}

// 個人戰績。網址 #diary?s=陣營&r=身分&b=版型&t=期間，#diary/編號 是其中一局
export default function DiaryPage({ sub }) {
  const book = useHandbook();
  const diary = useStore('diary');
  const { query } = useRoute();
  const [adding, setAdding] = useState(false);
  const [more, setMore] = useState(30);
  const [picture, setPicture] = useState(false);
  const join = new URLSearchParams(query).get('join');
  const code = new URLSearchParams(query).get('take');
  useEffect(() => { if (code) takeIn(code); }, [code]);
  const item = sub && diary.find((d) => d.id === sub);
  if (item) return <DiaryItem key={item.id} item={item} />;
  const q = Object.fromEntries(new URLSearchParams(query));
  const where = (patch) => new URLSearchParams(Object.entries({ ...q, ...patch }).filter(([k, v]) => v && ['s', 'r', 'b', 't', 'k'].includes(k))).toString();
  const pick = (patch) => go('diary', '', where(patch));
  const list = filterDiary(diary, q);
  const s = diaryStats(list);
  const on = [q.s && ['s', q.s === 'none' ? '不知道陣營的' : `${SIDES[q.s] || q.s}陣營`], q.r && ['r', q.r], q.b && ['b', q.b], isMonth(q.t) && ['t', monthName(q.t)]].filter(Boolean);
  const title = [isMonth(q.t) ? '' : RANGES[q.t] || '全部時間', ...on.map(([, l]) => l), q.k?.trim() && `搜尋「${q.k.trim()}」`].filter(Boolean).join('・');
  const copy = async () => { try { await navigator.clipboard.writeText([...list].reverse().map((d) => lineOf(d, true, true)).join('\n')); say(`已複製 ${list.length} 局`); } catch { say('這個瀏覽器不能自動複製'); } };
  const extra = [['首夜出局', s.first, '次', '局'], ['當警長的勝率', s.sheriff, '勝', '局'], ['放逐票投中狼人', s.votes, '中', '票']].filter(([, r]) => r.total);
  return (
    <>
      <InApp diary={diary} />
      <button type="button" className="btn primary big" onClick={() => setAdding(true)}><Plus size={18} />記一局</button>
      {BACKUP && <BackupLine />}
      {diary.length > 0 && (
        <div className="row wrap" style={{ gap: '.35rem' }}>
          <button type="button" aria-pressed={!q.t} className={`chip ${q.t ? '' : 'on'}`} onClick={() => pick({ t: '' })}>全部時間</button>
          {Object.entries(RANGES).map(([k, l]) => <button key={k} type="button" aria-pressed={q.t === k} className={`chip ${q.t === k ? 'on' : ''}`} onClick={() => pick({ t: k })}>{l}</button>)}
          {on.map(([k, l]) => <button key={k} type="button" className="chip on" aria-label={`取消只看${l}`} onClick={() => pick({ [k]: '' })}>只看{l}<X size={14} /></button>)}
        </div>
      )}
      {diary.length > 0 && <Find value={q.k || ''} onChange={(k) => swap('diary', '', where({ k }))} />}
      {list.length > 0 && (
        <section className="card stack">
          <div className="row between"><h2>勝率</h2>{q.b && book.boards.some((b) => b.name === q.b) && <a className="small" href={boardLink(q.b)} target="_blank" rel="noreferrer">在手冊看版型</a>}</div>
          <div className="inset total"><b>{percent(s.all)}</b><span><span className="bold">全部 {s.all.total} 局</span><span className="muted">{s.all.win} 勝 {s.all.total - s.all.win} 敗</span></span></div>
          <div className="sides">
            {s.sides.map((x) => <button key={x.key} type="button" aria-pressed={q.s === x.key} className="inset stat" onClick={() => pick({ s: q.s === x.key ? '' : x.key })}><small>{x.name}</small><b>{percent(x)}</b><small>{x.win} 勝 {x.total - x.win} 敗</small></button>)}
          </div>
          {s.lost > 0 && q.s !== 'none' && <button type="button" className="btn sm" onClick={() => pick({ s: 'none' })}>有 {s.lost} 局不知道陣營，點這裡補上</button>}
          {s.recent.length > 0 && <div className="stack" style={{ gap: '.35rem' }}><span className="small bold">最近 {s.recent.length} 局（左邊最新）</span><div className="lately">{s.recent.map((d) => <button key={d.id} type="button" className={`res ${d.win ? 'win' : 'lose'}`} aria-label={lineOf(d)} onClick={() => go('diary', d.id)}>{RESULT(d.win)}</button>)}</div>
            {(s.streak.n > 1 || s.best > 1) && <p className="small muted">{[s.streak.n > 1 && `目前 ${s.streak.n} 連${s.streak.win ? '勝' : '敗'}`, s.best > 1 && `最長 ${s.best} 連勝`].filter(Boolean).join('・')}</p>}</div>}
          {extra.map(([l, r, a, b]) => <p key={l} className="row between small"><span className="bold">{l}</span><span><b>{percent(r)}</b> <span className="muted">（{r.total} {b}裡 {r.win} {a}）</span></span></p>)}
          {s.all.total > 0 && <button type="button" className="btn" onClick={() => setPicture(true)}><Image size={16} />做成戰績圖</button>}
        </section>
      )}
      <Bars key={`r${q.r}`} title="各身分" rows={s.roles} color={roleColor} onPick={(r) => pick({ r: q.r === r ? '' : r })} />
      <Bars key={`b${q.b}`} title="各版型" rows={s.boards} onPick={(b) => pick({ b: q.b === b ? '' : b })} />
      {s.months.length > 1 && <Bars title="每個月" rows={s.months} label={monthName} onPick={(t) => pick({ t })} />}
      <section className="card stack">
        <div className="row between"><h2 className="row"><ClipboardList size={18} />紀錄 {list.length} 局</h2>{list.length > 0 && <button type="button" className="btn sm" onClick={copy}><Copy size={14} />複製文字</button>}</div>
        {list.slice(0, more).map((d) => <button key={d.id} type="button" className="list-btn game" onClick={() => go('diary', d.id)}><span>{lineOf({ ...d, win: null })}</span><small className={d.win === null ? '' : d.win ? 'ok bold' : 'danger bold'}>{RESULT(d.win) || '沒記勝敗'}{d.text ? '・有筆記' : ''}</small>{d.note && <span className="memo">{d.note}</span>}</button>)}
        {list.length > more && <button type="button" className="btn sm" onClick={() => setMore(more + 50)}>再看 {Math.min(50, list.length - more)} 局</button>}
        {!diary.length && <p className="muted small">還沒有紀錄。按「記一局」，打一行就好，例如「1/1 機通 機械狼 敗 學女巫」。</p>}
        {diary.length > 0 && !list.length && <p className="muted small">{q.k ? `找不到「${q.k}」，換個字或清掉搜尋看看。` : '這個條件沒有紀錄，換個條件看看。'}</p>}
        {!BACKUP && <p className="muted small">只存在這支手機，其他人看不到。換手機前按「複製文字」，到新手機的「記一局」貼上，就能帶過去（不含筆記和選填內容）。</p>}
      </section>
      {join && <JoinGame key={join} code={join} />}
      {picture && <DiaryPicture stats={s} title={title} onClose={() => setPicture(false)} />}
      {adding && <QuickAdd onClose={() => setAdding(false)} />}
    </>
  );
}
