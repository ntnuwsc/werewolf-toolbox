import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, BookMarked, Copy, Plus, Trophy, X } from 'lucide-react';
import GameBar from '../components/GameBar';
import RolePicker from '../components/RolePicker';
import { FinishNotes } from '../components/Diary';
import NoteVotes from '../components/NoteVotes';
import { boardRoles, campOf } from '../lib/handbook';
import { ask, edit as editGame, say, useStore } from '../lib/store';
import { boardOf, recording, seatsOf } from '../lib/game';
import { onReturn } from '../lib/storage';
import { go } from '../lib/route';
import { hasNotes } from '../lib/diary';
import { claimLines, notesChanged, notesText, reportsOn, wolfPit, EMPTY, RUN, TAGS, dayLabel, daysOf, readNotes, roleColor, sameVotes, voteRounds, writeNotes } from '../lib/notes';

// 私人筆記。只存在這台裝置；開新的一局就是新的一份。人數、版型、上警、出局和其他工具共用
export default function NotesPage() {
  const g = useStore('game');
  return <Notes key={g.id} g={g} />;
}

// 會跟著內容變高的輸入框
function Lines({ value, wide, ...rest }) {
  const ref = useRef(null);
  useLayoutEffect(() => { const e = ref.current; e.style.height = 'auto'; e.style.height = `${e.scrollHeight + 2}px`; }, [value, wide]);
  return <textarea ref={ref} className={`field lines ${wide ? 'wide' : ''}`} rows={1} value={value} {...rest} />;
}

// 全部在同一頁：上面選哪一天，每個號碼一列，同時看到身分、上警和那天的筆記；點號碼展開標記和其他天
function Notes({ g }) {
  const key = g.id;
  const seats = seatsOf(g);
  const [data, setData] = useState(() => { const d = readNotes(key); return { ...d, last: Math.max(d.last, g.day || 1) }; });
  useEffect(() => onReturn(() => { if (notesChanged()) setData(readNotes(key)); }), [key]); // 另一個分頁改過筆記
  const [day, setDay] = useState(recording(g) && g.day > 0 ? (g.day === 1 && g.pending ? 'up' : `d${g.day}`) : 'up');
  const [open, setOpen] = useState(null);
  const [picking, setPicking] = useState(null); // role｜claim
  const [newTag, setNewTag] = useState('');
  const [ending, setEnding] = useState(false);
  const board = boardOf(g);
  const roles = board ? boardRoles(board) : [];
  const days = daysOf(data.last);
  const tags = [...TAGS, ...data.tags];

  const update = (patch) => { const next = { ...data, ...patch }; setData(next); writeNotes(key, next); };
  const one = (s) => data.seats[s] || {};
  const edit = (s, patch) => update({ seats: { ...data.seats, [s]: { ...one(s), ...patch } } });
  const write = (s, d, v) => edit(s, { text: { ...one(s).text, [d]: v } });
  const nextRun = (s) => editGame((x) => { const v = { up: 'quit', quit: null }[x.run[s]]; if (v) x.run[s] = v; else if (x.run[s]) delete x.run[s]; else x.run[s] = 'up'; });
  const toggleTag = (s, t) => { const now = one(s).tags || []; edit(s, { tags: now.includes(t) ? now.filter((y) => y !== t) : [...now, t] }); };
  const addTag = (s) => {
    const t = newTag.trim();
    if (!t) return;
    update({ tags: tags.includes(t) ? data.tags : [...data.tags, t], seats: { ...data.seats, [s]: { ...one(s), tags: [...new Set([...(one(s).tags || []), t])] } } });
    setNewTag('');
  };
  const show = (s, pick = null) => { const same = open === s && picking === pick; setOpen(same ? null : s); setPicking(same ? null : pick); setNewTag(''); };
  const setOut = (s, on) => editGame((x) => { if (on) x.out[s] = { day: Number(day.slice(1)) || 1, phase: 'day', cause: 'other' }; else delete x.out[s]; });
  const runList = (k) => seats.filter((s) => g.run[s] === k).join('、') || '無';

  const rounds = voteRounds(data, g);
  const claims = claimLines(data, seats);
  const pit = wolfPit(data, seats);
  const wolves = roles.filter((r) => campOf(r) === 'wolf').length;
  const setCheck = (s, i, patch) => edit(s, { checks: one(s).checks.map((c, k) => (k === i ? { ...c, ...patch } : c)) });
  const copy = async () => { try { await navigator.clipboard.writeText(notesText(data, g, seats)); say('已複製筆記'); } catch { say('這個瀏覽器不能自動複製'); } };

  const Detail = (s) => {
    const cast = rounds.filter((r) => r.ballots[s]);
    const same = sameVotes(rounds, s, seats).slice(0, 3);
    const n = one(s);
    const out = g.out[s];
    const others = days.filter((d) => d !== day && n.text?.[d]);
    return (
      <div className="inset stack">
        <div className="row" style={{ gap: '.35rem' }}>{[['role', '身分'], ['claim', '自稱']].map(([k, l]) => <button key={k} type="button" aria-expanded={picking === k} className={`btn sm grow ${picking === k ? 'on' : ''}`} onClick={() => setPicking(picking === k ? null : k)}>{l}：<b style={{ color: n[k] ? roleColor(n[k]) : undefined }}>{n[k] || '選擇'}</b></button>)}</div>
        {picking && <RolePicker key={`${picking}-${g.board}`} value={n[picking]} boardRoles={roles} onPick={(r) => { edit(s, { [picking]: r }); setPicking(null); }} />}
        <label className="check small"><input type="checkbox" checked={data.me === s} onChange={(e) => update({ me: e.target.checked ? s : null })} />這是我</label>
        <div className="row wrap" style={{ gap: '.35rem' }}>{tags.map((t) => <button key={t} type="button" aria-pressed={Boolean(n.tags?.includes(t))} className={`chip ${n.tags?.includes(t) ? 'on' : ''}`} onClick={() => toggleTag(s, t)}>{t}</button>)}</div>
        {(n.checks || []).map((c, i) => (
          <div key={i} className="check-row">
            <select className="field" aria-label="哪一夜" value={c.night} onChange={(e) => setCheck(s, i, { night: Number(e.target.value) })}>{Array.from({ length: Math.max(8, c.night) }, (_, k) => <option key={k} value={k + 1}>第{k + 1}夜</option>)}</select>
            <select className="field" aria-label="驗了誰" value={c.target || ''} onChange={(e) => setCheck(s, i, { target: Number(e.target.value) || null })}><option value="">驗誰</option>{seats.map((t) => <option key={t} value={t}>{t} 號</option>)}</select>
            <select className="field" aria-label="報什麼" value={c.result} onChange={(e) => setCheck(s, i, { result: e.target.value })}><option>金水</option><option>查殺</option>{[...new Set(roles)].map((r) => <option key={r}>{r}</option>)}</select>
            <button type="button" className="btn sm" style={{ padding: 0 }} aria-label="刪除這條查驗" onClick={() => edit(s, { checks: n.checks.filter((_, k) => k !== i) })}><X size={15} /></button>
          </div>
        ))}
        <div className="row"><button type="button" className="btn sm" style={{ flex: 'none' }} onClick={() => edit(s, { checks: [...(n.checks || []), { night: (n.checks?.at(-1)?.night || 0) + 1, target: null, result: '金水' }] })}><Plus size={14} />報查驗</button>
          <input className="field grow" style={{ minWidth: 0 }} maxLength={40} aria-label="警徽流" placeholder="警徽流" value={n.badge || ''} onChange={(e) => edit(s, { badge: e.target.value })} /></div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); addTag(s); }}><input className="field grow" maxLength={8} placeholder="自訂標記" aria-label="自訂標記" value={newTag} onChange={(e) => setNewTag(e.target.value)} /><button type="submit" className="btn sm" disabled={!newTag.trim()}>加入</button></form>
        {others.map((d) => <p key={d} className="small" style={{ whiteSpace: 'pre-wrap' }}><b className="muted">{dayLabel(d)}：</b>{n.text[d]}</p>)}
        {cast.length > 0 && <p className="small"><b className="muted">投票：</b>{cast.map((r) => `${r.label}→${r.ballots[s]}`).join('、')}{same.length > 0 && <><br /><b className="muted">最常同票：</b>{same.map((x) => `${x.seat} 號 ${x.same} 次`).join('、')}</>}</p>}
        {recording(g) ? out && <p className="muted small">第 {out.day} {out.phase === 'night' ? '夜' : '天'}出局</p>
          : <label className="check small"><input type="checkbox" checked={Boolean(out)} onChange={(e) => setOut(s, e.target.checked)} />已出局</label>}
      </div>
    );
  };

  return (
    <>
      <GameBar />
      <section className="card stack notes">
        <div className="scroll-x day-tabs">{days.map((d) => <button key={d} type="button" aria-pressed={day === d} className={`chip ${day === d ? 'on' : ''}`} onClick={() => setDay(d)}>{dayLabel(d)}</button>)}
          <button type="button" className="chip add" disabled={data.last >= 20} onClick={() => { update({ last: data.last + 1 }); setDay(`d${data.last + 1}`); }}>＋下一天</button></div>
        {seats.map((s) => {
          const n = one(s);
          const run = g.run[s];
          const wide = (n.text?.[day] || '').length > 12; // 字多時換到下一行，用整列的寬度
          const extra = [data.me === s && '我', n.claim && `跳${n.claim}`, ...reportsOn(data, s, seats), ...(n.tags || [])].filter(Boolean);
          return (
            <div key={s} className={`note-row ${g.out[s] ? 'out' : ''}`}>
              <div className="note-main">
                <button type="button" className={`note-seat ${open === s ? 'on' : ''}`} aria-expanded={open === s} aria-label={`${s} 號的詳細筆記`} onClick={() => (open === s ? show(s, picking) : show(s))}>{s}<ChevronDown size={13} style={{ transform: open === s ? 'rotate(180deg)' : undefined }} /></button>
                <button type="button" className="note-role ellipsis" aria-label={`${s} 號的身分`} style={{ color: n.role ? roleColor(n.role) : 'var(--text-muted)' }} onClick={() => show(s, 'role')}>{n.role || '身分'}</button>
                <button type="button" className={`note-run ${run || ''}`} aria-label={`${s} 號：${RUN[run] || '沒有上警'}`} onClick={() => nextRun(s)}>{RUN[run] || '警'}</button>
                {wide && <span className="note-side">{open === s ? '' : extra.join('・')}</span>}
                <Lines key="text" wide={wide} maxLength={500} aria-label={`${s} 號${dayLabel(day)}的筆記`} placeholder={g.names[s] || '筆記'} value={n.text?.[day] || ''} onChange={(e) => write(s, day, e.target.value)} />
              </div>
              {extra.length > 0 && !wide && open !== s && <p className="note-tags">{extra.join('・')}</p>}
              {open === s && Detail(s)}
            </div>
          );
        })}
        <label className="stack"><span className="bold small">{dayLabel(day)}的整體筆記</span><Lines maxLength={1000} placeholder="查驗、想法" value={data.free[day] || ''} onChange={(e) => update({ free: { ...data.free, [day]: e.target.value } })} /></label>
        <p className="small">上警：{runList('up')}；退水：{runList('quit')}</p>
        <p className="muted small">點「警」依序是上警、退水、清除。點號碼可以加標記、看其他天的筆記。只存在這支手機，其他人看不到。</p>
        {hasNotes(data) && <button type="button" className="btn" onClick={copy}><Copy size={16} />複製整份筆記</button>}
        {hasNotes(data) && <button type="button" className="btn sm plain" onClick={async () => { if (await ask('清空這局的筆記和票型？')) { const next = { ...EMPTY, last: data.last }; setData(next); writeNotes(key, next); setOpen(null); } }}>清空筆記</button>}
      </section>
      {(claims.length > 0 || pit.length > 0) && (
        <section className="card stack">
          <h2>整理</h2>
          {pit.length > 0 && <p><b className="danger">狼坑：</b>{pit.join('、')}{wolves > 0 && <span className="muted small">（{pit.length}/{wolves}）</span>}</p>}
          {claims.length > 0 && <ul className="claims list">{claims.map((c) => <li key={c.seat}><b>{c.seat} 號{c.claim && `跳${c.claim}`}</b>{c.text && `：${c.text}`}</li>)}</ul>}
        </section>
      )}
      <div className="row"><button type="button" className="btn grow" onClick={() => setEnding(true)}><Trophy size={17} />這一局打完了</button><button type="button" className="btn grow" onClick={() => go('diary')}><BookMarked size={17} />個人戰績</button></div>
      {ending && <FinishNotes g={g} data={data} onMe={(me) => update({ me })} onClose={() => setEnding(false)} />}
      <NoteVotes g={g} data={data} day={day} seats={seats} onVotes={(votes) => update({ votes })} />
    </>
  );
}
