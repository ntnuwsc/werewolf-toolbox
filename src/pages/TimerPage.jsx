import { useState } from 'react';
import { ChevronLeft, ChevronRight, Dices, ListOrdered, Pause, Play, RotateCcw, Settings2 } from 'lucide-react';
import { Modal } from '../components/ui';
import AmbienceControl from '../components/AmbienceControl';
import { edit, set, TIMER_PREFS, useStore, ask } from '../lib/store';
import { aliveOf, isAlive, seatName } from '../lib/game';
import { addTime, buildQueue, chooseLength, jumpSpeaker, moveSpeaker, pauseTimer, resetTimer, setQueue, speakerOf, startTimer, useSeconds } from '../lib/timer';
import { playSound } from '../lib/sound';
import { clock } from '../lib/format';
import { go } from '../lib/route';

function Prefs({ onClose }) {
  const prefs = useStore('prefs');
  const [slots, setSlots] = useState(() => [...prefs.slots.map(String), '', '', '', '', '', ''].slice(0, 6));
  const [warn, setWarn] = useState(String(prefs.warn));
  const list = [...new Set(slots.filter(Boolean).map(Number))].sort((a, b) => a - b);
  const bad = !list.length || list.some((n) => !(n >= 5 && n <= 600)) || warn === '' || Number(warn) > 30;
  const digits = (v) => v.replace(/\D/g, '').slice(0, 3);
  const keep = (p) => { set({ prefs: { ...prefs, ...p } }); onClose(); };
  return (
    <Modal title="計時器設定" icon={<Settings2 size={20} />} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={() => keep(TIMER_PREFS)}>恢復預設</button><button type="button" className="btn primary" disabled={bad} onClick={() => keep({ slots: list, warn: Number(warn) })}>儲存</button></>}>
      <span className="bold">常用秒數（5–600 秒，最多 6 個，留空就不顯示）</span>
      <div className="grid3">{slots.map((v, i) => <input key={i} className="field code" inputMode="numeric" aria-label={`第 ${i + 1} 個秒數`} placeholder="—" value={v} onChange={(e) => setSlots(slots.map((x, k) => (k === i ? digits(e.target.value) : x)))} />)}</div>
      <label className="row between"><span className="bold">剩幾秒開始每秒提醒（0 為不提醒）</span><input className="field code" style={{ width: 90 }} inputMode="numeric" value={warn} onChange={(e) => setWarn(digits(e.target.value).slice(0, 2))} /></label>
      {bad && <p className="warn small">秒數要在 5–600 之間，提醒最多 30 秒。</p>}
      <button type="button" className="btn sm" onClick={() => playSound(880, 'sawtooth', 0.5)}>試聽時間到的聲音</button>
    </Modal>
  );
}

// 沒有用轉盤時，也可以自己選從幾號開始
function QueueModal({ onClose }) {
  const g = useStore('game');
  const alive = aliveOf(g);
  const [start, setStart] = useState(alive[0]);
  const [dir, setDir] = useState('cw');
  const queue = buildQueue(alive, start, dir);
  return (
    <Modal title="發言順序" icon={<ListOrdered size={20} />} onClose={onClose} footer={<button type="button" className="btn primary" onClick={() => { setQueue(queue); onClose(); }}>使用這個順序</button>}>
      <span className="bold">從幾號開始</span>
      <div className="row wrap" style={{ gap: '.4rem' }}>{alive.map((s) => <button key={s} type="button" aria-pressed={start === s} className={`chip seat-chip ${start === s ? 'on' : ''}`} onClick={() => setStart(s)}>{s}</button>)}</div>
      <div className="row">{[['cw', '順時針 ↻'], ['ccw', '逆時針 ↺']].map(([k, l]) => <button key={k} type="button" aria-pressed={dir === k} className={`btn grow ${dir === k ? 'on' : ''}`} onClick={() => setDir(k)}>{l}</button>)}</div>
      <p className="small muted">{queue.join(' → ')}</p>
    </Modal>
  );
}

export default function TimerPage() {
  const t = useStore('timer');
  const g = useStore('game');
  const prefs = useStore('prefs');
  const left = useSeconds();
  const [open, setOpen] = useState(null);
  const running = Boolean(t.endAt) && left > 0;
  const who = speakerOf(g);
  const full = Math.max(t.length, left);
  const R = 46; const C = 2 * Math.PI * R;
  const spoken = Object.entries(g.speech).filter(([, v]) => v > 0);
  const extra = Object.entries(g.added || {});
  const done = g.queue.length > 0 && !who;
  return (
    <>
      <section className="card stack" style={{ gap: '1rem' }}>
        {g.queue.length > 0 && <h2 className="center-text">{who ? `${seatName(g, who)} 發言` : '這一輪發言結束'}</h2>}
        {who && g.added?.[who] > 0 && <p className="warn small bold center-text">這局已加時 {g.added[who]} 次</p>}
        <button type="button" className={`dial ${left <= prefs.warn ? 'low' : ''}`} onClick={running ? pauseTimer : startTimer} aria-label={running ? '暫停' : '開始'}>
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle className="track" cx="50" cy="50" r={R} /><circle className="left" cx="50" cy="50" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, left / full))} opacity={left ? 1 : 0} /></svg>
          <span><span className="num" role="timer">{left}</span><br /><span className="state">{running ? '點一下暫停' : left ? '點一下開始' : '時間到'}</span></span>
        </button>
        <div className="row">
          <button type="button" className={`btn big grow ${running ? 'warn' : 'primary'}`} onClick={running ? pauseTimer : startTimer}>{running ? <Pause size={18} /> : <Play size={18} />}{running ? '暫停' : left ? '開始' : '再一次'}</button>
          <button type="button" className="btn big" onClick={() => addTime(30)}>+30 秒</button>
          <button type="button" className="btn big" onClick={resetTimer} aria-label="重置"><RotateCcw size={18} /></button>
        </div>
        <div className="row" style={{ gap: '.35rem' }}>
          {prefs.slots.map((s) => <button key={s} type="button" aria-pressed={t.length === s} className={`btn sm grow ${t.length === s ? 'on' : ''}`} style={{ padding: '.3rem 0' }} onClick={() => chooseLength(s)}>{s}</button>)}
          <button type="button" className="btn sm" style={{ padding: '.3rem .5rem' }} onClick={() => setOpen('prefs')} aria-label="計時器設定"><Settings2 size={15} /></button>
        </div>
      </section>

      <section className="card stack">
        <div className="row between"><h2>發言順序</h2>{g.queue.length > 0 && <button type="button" className="btn sm plain" onClick={() => setQueue([])}>取消順序</button>}</div>
        {g.queue.length ? (
          <>
            <div className="row wrap" style={{ gap: '.35rem' }}>{g.queue.map((s, i) => <button key={s} type="button" aria-label={`輪到 ${s} 號`} disabled={!isAlive(g, s)} className={`chip seat-chip ${i === g.at ? 'on' : ''}`} style={{ opacity: i < g.at || !isAlive(g, s) ? 0.45 : 1 }} onClick={() => jumpSpeaker(i)}>{s}</button>)}</div>
            <div className="row">
              <button type="button" className="btn" disabled={g.at === 0} onClick={() => moveSpeaker(-1)}><ChevronLeft size={17} />上一位</button>
              <button type="button" className="btn primary grow" disabled={done} onClick={() => moveSpeaker(1)}>{g.queue.slice(g.at + 1).some((s) => isAlive(g, s)) ? '下一位，開始計時' : '結束這一輪'}<ChevronRight size={17} /></button>
            </div>
          </>
        ) : (
          <>
            <p className="muted small">排好順序後，按「下一位」會自動換人並重新計時，也會累計每個人的發言時間。</p>
            <div className="row"><button type="button" className="btn grow" onClick={() => go('wheel')}><Dices size={17} />用轉盤決定</button><button type="button" className="btn grow" onClick={() => setOpen('queue')}><ListOrdered size={17} />自己選</button></div>
          </>
        )}
        {extra.length > 0 && <p className="small"><b className="muted">已加時：</b>{extra.map(([s, v]) => `${s} 號${v > 1 ? ` ${v} 次` : ''}`).join('、')}</p>}
        {spoken.length > 0 && <details><summary className="small">發言總時間</summary><p className="small">{spoken.map(([s, v]) => `${s} 號 ${clock(v)}`).join('、')}</p><button type="button" className="btn sm" style={{ marginTop: '.5rem' }} onClick={async () => { if (await ask('清空發言總時間和加時紀錄？')) edit((x) => { x.speech = {}; x.added = {}; }); }}>清空</button></details>}
      </section>
      <section className="card"><AmbienceControl /></section>
      {open === 'prefs' && <Prefs onClose={() => setOpen(null)} />}
      {open === 'queue' && <QueueModal onClose={() => setOpen(null)} />}
    </>
  );
}
