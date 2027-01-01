import { useState } from 'react';
import { ClipboardList, Copy, Plus, X } from 'lucide-react';
import QuickAdd from '../components/QuickAdd';
import BackupCard from '../components/Backup';
import { BACKUP } from '../lib/env';
import { DiaryItem } from '../components/Diary';
import { say, useStore } from '../lib/store';
import { diaryStats, filterDiary, lineOf, percent, RANGES, RESULT, SIDES } from '../lib/diary';
import { boardLink, useHandbook } from '../lib/handbook';
import { roleColor } from '../lib/notes';
import { go, useRoute } from '../lib/route';

// 場數和勝率的長條。點一下就只看這個身分或版型
function Bars({ title, rows, color, onPick }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  return (
    <section className="card stack">
      <h2>{title}</h2>
      {(all ? rows : rows.slice(0, 6)).map((r) => (
        <button key={r.name} type="button" className="bar" onClick={() => onPick(r.name)} aria-label={`只看${r.name}：${r.total} 局，勝率 ${percent(r)}`}>
          <span className="ellipsis" style={{ color: color?.(r.name) }}>{r.name}</span><span className="bar-track"><i style={{ width: `${(r.win / r.total) * 100}%` }} /></span><b>{percent(r)}</b><small>{r.win}/{r.total}</small>
        </button>
      ))}
      {rows.length > 6 && <button type="button" className="btn sm" onClick={() => setAll(!all)}>{all ? '收合' : `看全部 ${rows.length} 個`}</button>}
    </section>
  );
}

// 個人戰績。網址 #diary?s=陣營&r=身分&b=版型&t=期間，#diary/編號 是其中一局
export default function DiaryPage({ sub }) {
  const book = useHandbook();
  const diary = useStore('diary');
  const { query } = useRoute();
  const [adding, setAdding] = useState(false);
  const [more, setMore] = useState(30);
  const item = sub && diary.find((d) => d.id === sub);
  if (item) return <DiaryItem key={item.id} item={item} />;
  const q = Object.fromEntries(new URLSearchParams(query));
  const pick = (patch) => go('diary', '', new URLSearchParams(Object.entries({ ...q, ...patch }).filter(([k, v]) => v && 'srbt'.includes(k))).toString());
  const list = filterDiary(diary, q);
  const s = diaryStats(list);
  const on = [q.s && ['s', `${SIDES[q.s] || q.s}陣營`], q.r && ['r', q.r], q.b && ['b', q.b]].filter(Boolean);
  const copy = async () => { try { await navigator.clipboard.writeText([...list].reverse().map((d) => lineOf(d, true)).join('\n')); say(`已複製 ${list.length} 局`); } catch { say('這個瀏覽器不能自動複製'); } };
  const extra = [['首夜出局', s.first, '次', '局'], ['當警長的勝率', s.sheriff, '勝', '局'], ['放逐票投中狼人', s.votes, '中', '票']].filter(([, r]) => r.total);
  return (
    <>
      <button type="button" className="btn primary big" onClick={() => setAdding(true)}><Plus size={18} />記一局</button>
      {diary.length > 0 && (
        <div className="row wrap" style={{ gap: '.35rem' }}>
          <button type="button" aria-pressed={!q.t} className={`chip ${q.t ? '' : 'on'}`} onClick={() => pick({ t: '' })}>全部時間</button>
          {Object.entries(RANGES).map(([k, l]) => <button key={k} type="button" aria-pressed={q.t === k} className={`chip ${q.t === k ? 'on' : ''}`} onClick={() => pick({ t: k })}>{l}</button>)}
          {on.map(([k, l]) => <button key={k} type="button" className="chip on" aria-label={`取消只看${l}`} onClick={() => pick({ [k]: '' })}>只看{l}<X size={14} /></button>)}
        </div>
      )}
      {list.length > 0 && (
        <section className="card stack">
          <div className="row between"><h2>勝率</h2>{q.b && book.boards.some((b) => b.name === q.b) && <a className="small" href={boardLink(q.b)} target="_blank" rel="noreferrer">在手冊看版型</a>}</div>
          <div className="row wrap">
            <span className="inset stat"><small>全部</small><b>{percent(s.all)}</b><small>{s.all.win} 勝 {s.all.total - s.all.win} 敗</small></span>
            {s.sides.map((x) => <button key={x.key} type="button" aria-pressed={q.s === x.key} className="inset stat" onClick={() => pick({ s: q.s === x.key ? '' : x.key })}><small>{x.name}</small><b>{percent(x)}</b><small>{x.win} 勝 {x.total - x.win} 敗</small></button>)}
          </div>
          {s.recent.length > 0 && <div className="stack" style={{ gap: '.35rem' }}><span className="small bold">最近 {s.recent.length} 局（左邊最新）</span><div className="lately">{s.recent.map((d) => <button key={d.id} type="button" className={`res ${d.win ? 'win' : 'lose'}`} aria-label={lineOf(d)} onClick={() => go('diary', d.id)}>{RESULT(d.win)}</button>)}</div>
            {(s.streak.n > 1 || s.best > 1) && <p className="small muted">{[s.streak.n > 1 && `目前 ${s.streak.n} 連${s.streak.win ? '勝' : '敗'}`, s.best > 1 && `最長 ${s.best} 連勝`].filter(Boolean).join('・')}</p>}</div>}
          {extra.map(([l, r, a, b]) => <p key={l} className="row between small"><span className="bold">{l}</span><span><b>{percent(r)}</b> <span className="muted">（{r.total} {b}裡 {r.win} {a}）</span></span></p>)}
        </section>
      )}
      <Bars key={`r${q.r}`} title="各身分" rows={s.roles} color={roleColor} onPick={(r) => pick({ r: q.r === r ? '' : r })} />
      <Bars key={`b${q.b}`} title="各版型" rows={s.boards} onPick={(b) => pick({ b: q.b === b ? '' : b })} />
      <section className="card stack">
        <div className="row between"><h2 className="row"><ClipboardList size={18} />紀錄 {list.length} 局</h2>{list.length > 0 && <button type="button" className="btn sm" onClick={copy}><Copy size={14} />複製文字</button>}</div>
        {list.slice(0, more).map((d) => <button key={d.id} type="button" className="list-btn game" onClick={() => go('diary', d.id)}><span>{lineOf({ ...d, win: null })}</span><small className={d.win === null ? '' : d.win ? 'ok bold' : 'danger bold'}>{RESULT(d.win) || '沒記勝敗'}{d.text ? '・有筆記' : ''}</small></button>)}
        {list.length > more && <button type="button" className="btn sm" onClick={() => setMore(more + 50)}>再看 {Math.min(50, list.length - more)} 局</button>}
        {!diary.length && <p className="muted small">還沒有紀錄。按「記一局」，打「12/31 機通 狼人（敗）」這樣一行就好。</p>}
        {diary.length > 0 && !list.length && <p className="muted small">這個條件沒有紀錄，換個條件看看。</p>}
        {!BACKUP && <p className="muted small">只存在這支手機，其他人看不到。換手機前按「複製文字」，到新手機的「記一局」貼上，就能帶過去（不含筆記和選填內容）。</p>}
      </section>
      {BACKUP && <BackupCard />}
      {adding && <QuickAdd onClose={() => setAdding(false)} />}
    </>
  );
}
