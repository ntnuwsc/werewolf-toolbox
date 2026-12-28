import { useState } from 'react';
import GameBar from '../components/GameBar';
import RolePicker from '../components/RolePicker';
import { boardRoles as rolesOf } from '../lib/handbook';
import { edit as editGame, useStore, ask } from '../lib/store';
import { boardOf, recording, seatsOf } from '../lib/game';
import { go } from '../lib/route';
import { EMPTY, RUN, TAGS, dayLabel, daysOf, isBlank, readNotes, roleColor, writeNotes } from '../lib/notes';

const SmallBtn = ({ on, children, ...rest }) => <button type="button" aria-pressed={on} className={`btn sm grow ${on ? 'on' : ''}`} style={{ padding: '.3rem .2rem' }} {...rest}>{children}</button>;

const VIEWS = [['seat', '按號碼'], ['day', '按天'], ['run', '上警退水']];

// 私人筆記。只存在這台裝置；開新的一局就是新的一份。人數、版型、上警、出局和其他工具共用
export default function NotesPage({ sub }) {
  const g = useStore('game');
  return <Notes key={g.id} g={g} view={VIEWS.some((v) => v[0] === sub) ? sub : 'seat'} />;
}

function Notes({ g, view }) {
  const gameKey = g.id;
  const seats = seatsOf(g);
  const today = recording(g) && g.day > 0 ? (g.day === 1 && g.pending ? 'up' : `d${g.day}`) : null;
  const [data, setData] = useState(() => { const d = readNotes(gameKey); return { ...d, last: Math.max(d.last, g.day || 1) }; });
  const [seat, setSeat] = useState(null);
  const [day, setDay] = useState(today || 'up');
  const [picking, setPicking] = useState(null); // role｜claim
  const [newTag, setNewTag] = useState('');
  const custom = undefined;
  const board = boardOf(g);
  const roles = board ? rolesOf(board) : [];
  const isOut = (s) => Boolean(g.out[s]);
  const setRun = (s, v) => editGame((x) => { if (v) x.run[s] = v; else delete x.run[s]; });

  const update = (patch) => { const next = { ...data, ...patch }; setData(next); writeNotes(gameKey, next); };
  const one = (s) => ({ ...data.seats[s], run: g.run[s] || null });
  const edit = (s, patch) => update({ seats: { ...data.seats, [s]: { ...data.seats[s], ...patch } } });
  const days = daysOf(data.last);
  const allTags = [...TAGS, ...data.tags];
  const x = seat ? one(seat) : {};
  const toggleTag = (t) => edit(seat, { tags: x.tags?.includes(t) ? x.tags.filter((y) => y !== t) : [...(x.tags || []), t] });
  const addTag = () => {
    const t = newTag.trim();
    if (!t) return;
    update({ tags: allTags.includes(t) ? data.tags : [...data.tags, t], seats: { ...data.seats, [seat]: { ...data.seats[seat], tags: [...new Set([...(x.tags || []), t])] } } });
    setNewTag('');
  };
  const nextRun = { null: 'up', up: 'quit', quit: null };
  const open = (s) => { setSeat(seat === s ? null : s); setPicking(null); };

  const Seat = (s) => {
    const n = one(s);
    const extra = [n.claim && `跳${n.claim}`, ...(n.tags || [])].filter(Boolean);
    return (
      <button key={s} type="button" aria-label={`${s} 號`} aria-pressed={view === 'seat' && seat === s} className={`tile ${view === 'seat' && seat === s ? 'on' : ''} ${isOut(s) ? 'out' : ''}`} style={{ minHeight: 66, justifyContent: 'flex-start', gap: '.05rem' }}
        onClick={() => (view === 'run' ? setRun(s, nextRun[n.run]) : open(s))}>
        <span className="row" style={{ gap: '.2rem' }}>{s}{n.run && <small className={n.run === 'up' ? 'warn' : 'muted'} style={{ textDecoration: n.run === 'quit' ? 'line-through' : 'none' }}>警</small>}</span>
        <span className="ellipsis" style={{ fontSize: '.85rem', color: n.role ? roleColor(n.role, custom) : 'var(--text-muted)' }}>{n.role || '—'}</span>
        <span className="sub ellipsis">{extra.join('・') || (isBlank(n) || n.role || n.run ? '' : '有筆記')}</span>
      </button>
    );
  };
  const DayTabs = (
    <div className="scroll-x">{days.map((d) => <button key={d} type="button" aria-pressed={day === d} className={`chip ${day === d ? 'on' : ''}`} onClick={() => setDay(d)}>{dayLabel(d)}</button>)}
      <button type="button" className="chip" disabled={data.last >= 20} onClick={() => { update({ last: data.last + 1 }); setDay(`d${data.last + 1}`); }}>＋下一天</button></div>
  );
  const Pick = (key, label) => <button type="button" className={`btn sm grow ${picking === key ? 'on' : ''}`} onClick={() => setPicking(picking === key ? null : key)}>{label}：<b style={{ color: x[key] ? roleColor(x[key], custom) : undefined }}>{x[key] || '選擇'}</b></button>;

  return (
    <>
      <GameBar />
      <section className="card stack">
      <div className="row" style={{ gap: '.35rem' }}>{VIEWS.map(([k, l]) => <SmallBtn key={k} on={view === k} onClick={() => go('notes', k === 'seat' ? '' : k)}>{l}</SmallBtn>)}</div>
      {view === 'run' && <p className="small">點一下是上警，再點是退水，第三下清除。</p>}
      {view !== 'day' && <div className="grid4">{seats.map(Seat)}</div>}
      {view === 'run' && <p className="small">{Object.entries(RUN).map(([k, l]) => `${l}：${seats.filter((s) => one(s).run === k).join('、') || '無'}`).join('；')}</p>}

      {view === 'seat' && (seat ? (
        <div className="inset stack">
          <span className="row between"><span className="bold">{seat} 號 {g.names[seat] || ''}</span><span className="row" style={{ gap: '.35rem' }}>{Object.entries(RUN).map(([k, l]) => <button key={k} type="button" aria-pressed={x.run === k} className={`btn sm ${x.run === k ? 'on' : ''}`} onClick={() => setRun(seat, x.run === k ? null : k)}>{l}</button>)}</span></span>
          <div className="row" style={{ gap: '.35rem' }}>{Pick('role', '身分')}{Pick('claim', '自稱')}</div>
          {picking && <RolePicker key={`${picking}-${g.board}`} value={x[picking]} boardRoles={roles} custom={custom} onPick={(r) => { edit(seat, { [picking]: r }); setPicking(null); }} />}
          <div className="row wrap" style={{ gap: '.35rem' }}>{allTags.map((t) => <button key={t} type="button" aria-pressed={Boolean(x.tags?.includes(t))} className={`chip ${x.tags?.includes(t) ? 'on' : ''}`} onClick={() => toggleTag(t)}>{t}</button>)}</div>
          <form className="row" onSubmit={(e) => { e.preventDefault(); addTag(); }}><input className="field grow" maxLength={8} placeholder="自訂標記" aria-label="自訂標記" value={newTag} onChange={(e) => setNewTag(e.target.value)} /><button type="submit" className="btn sm" disabled={!newTag.trim()}>加入</button></form>
          {recording(g) ? isOut(seat) && <p className="muted small">第 {g.out[seat].day} {g.out[seat].phase === 'night' ? '夜' : '天'}出局</p>
            : <label className="check small"><input type="checkbox" checked={isOut(seat)} onChange={(e) => { const on = e.target.checked; editGame((y) => { if (on) y.out[seat] = { day: Number(day.slice(1)) || 1, phase: 'day', cause: 'other' }; else delete y.out[seat]; }); }} />已出局</label>}
          {DayTabs}
          <textarea className="field" rows={3} maxLength={500} aria-label={`${seat} 號${dayLabel(day)}的筆記`} placeholder={`${dayLabel(day)}的發言重點`} style={{ resize: 'vertical' }} value={x.text?.[day] || ''} onChange={(e) => edit(seat, { text: { ...x.text, [day]: e.target.value } })} />
          {days.filter((d) => d !== day && x.text?.[d]).map((d) => <p key={d} className="small" style={{ whiteSpace: 'pre-wrap' }}><b className="muted">{dayLabel(d)}：</b>{x.text[d]}</p>)}
        </div>
      ) : <p className="muted small">點號碼來記錄。只存在這支手機，其他人看不到。</p>)}

      {view === 'day' && (
        <div className="stack">
          {DayTabs}
          <label className="stack"><span className="bold small">{dayLabel(day)}的整體筆記</span><textarea className="field" rows={2} maxLength={1000} placeholder="查驗、票型、想法" style={{ resize: 'vertical' }} value={data.free[day] || ''} onChange={(e) => update({ free: { ...data.free, [day]: e.target.value } })} /></label>
          {seats.map((s) => <label key={s} className="row" style={{ alignItems: 'flex-start' }}><span className="bold small" style={{ width: 58, flex: 'none', paddingTop: '.5rem' }}>{s} 號<span className="ellipsis" style={{ display: 'block', color: one(s).role ? roleColor(one(s).role, custom) : undefined }}>{one(s).role || ''}</span></span><textarea className="field" rows={1} maxLength={500} aria-label={`${s} 號${dayLabel(day)}的筆記`} style={{ resize: 'vertical' }} value={one(s).text?.[day] || ''} onChange={(e) => edit(s, { text: { ...one(s).text, [day]: e.target.value } })} /></label>)}
        </div>
      )}

      {(Object.values(data.seats).some((n) => !isBlank(n)) || Object.values(data.free).some(Boolean)) && <button type="button" className="btn sm plain" onClick={async () => { if (await ask('清空這局的筆記？')) { const next = { ...EMPTY, last: data.last }; setData(next); writeNotes(gameKey, next); setSeat(null); } }}>清空筆記</button>}
      </section>
    </>
  );
}
