import { useState } from 'react';
import { Compass, Dices, ListOrdered } from 'lucide-react';
import GameBar from '../components/GameBar';
import Wheel, { useSpin } from '../components/Wheel';
import BoardWheel from '../components/BoardWheel';
import CustomWheel from '../components/CustomWheel';
import { set, useStore } from '../lib/store';
import { aliveOf, isAlive, seatsOf, upOf } from '../lib/game';
import { buildQueue, setQueue } from '../lib/timer';
import { go } from '../lib/route';

const KINDS = [['', '發言'], ['board', '抽版型'], ['custom', '自訂']];
const DIRS = { 順: ['cw', '順時針'], 逆: ['ccw', '逆時針'] };

export default function WheelPage({ sub }) {
  const kind = KINDS.some((k) => k[0] === sub) ? sub : '';
  return (
    <>
      <div className="row" style={{ gap: '.35rem' }}>{KINDS.map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} className={`btn grow ${kind === k ? 'on' : ''}`} onClick={() => go('wheel', k)}>{l}</button>)}</div>
      {kind !== 'custom' && <GameBar />}
      {kind === 'board' ? <BoardWheel /> : kind === 'custom' ? <CustomWheel /> : <SpeechWheel />}
    </>
  );
}

function SpeechWheel() {
  const g = useStore('game');
  const prefs = useStore('prefs');
  const num = useSpin();
  const dir = useSpin(270);
  const [own, setOwn] = useState(null);

  const all = seatsOf(g);
  const pools = {
    all: ['全部', all], alive: ['存活', aliveOf(g)], up: ['警上', upOf(g).filter((s) => isAlive(g, s))], tied: ['平票', g.tied.filter((s) => isAlive(g, s))],
    dead: ['昨晚出局', all.filter((s) => g.out[s]?.phase === 'night' && g.out[s].day === g.day)],
    own: ['自選', (own || aliveOf(g)).filter((s) => s <= g.seats)]
  };
  const mode = pools[prefs.wheel] && (prefs.wheel === 'own' || pools[prefs.wheel][1].length) ? prefs.wheel : 'alive';
  const pool = pools[mode][1];
  const busy = num.spin || dir.spin;
  const choose = (k) => { set({ prefs: { ...prefs, wheel: k } }); num.clear(); };
  const toggle = (s) => { const now = pools.own[1]; setOwn(now.includes(s) ? now.filter((x) => x !== s) : [...now, s].sort((a, b) => a - b)); num.clear(); };
  const spinNum = () => num.spinTo(pool);
  const spinDir = () => dir.spinTo(Object.keys(DIRS));
  const queue = num.hit && dir.hit ? buildQueue(mode === 'dead' ? aliveOf(g) : pool, num.hit, DIRS[dir.hit][0]) : null;

  return (
    <section className="card stack" style={{ gap: '1rem' }}>
      <div className="row wrap" style={{ gap: '.35rem' }}>
        {Object.entries(pools).filter(([k, p]) => ['all', 'alive', 'own'].includes(k) || p[1].length).map(([k, [label, seats]]) => <button key={k} type="button" disabled={busy} aria-pressed={mode === k} className={`chip ${mode === k ? 'on' : ''}`} onClick={() => choose(k)}>{label} {seats.length}</button>)}
      </div>
      {mode === 'own' && <div className="row wrap" style={{ gap: '.35rem' }}>{all.map((s) => <button key={s} type="button" disabled={busy} aria-pressed={pool.includes(s)} aria-label={`${s} 號`} className={`chip seat-chip ${pool.includes(s) ? 'on' : ''}`} onClick={() => toggle(s)}>{s}</button>)}</div>}
      <div className="wheels">
        <div className="stack">
          <Wheel items={pool} turn={num.turn} spinning={num.spin} label="號碼轉盤" />
          <p className="answer" aria-live="polite">{num.hit ? `${num.hit} 號` : num.spin ? '轉動中…' : <span className="muted small">{pool.length} 個號碼</span>}</p>
          <button type="button" className="btn" disabled={busy || !pool.length} onClick={spinNum}><Dices size={17} />只轉號碼</button>
        </div>
        <div className="stack">
          <Wheel items={Object.keys(DIRS)} turn={dir.turn} spinning={dir.spin} label="方向轉盤" />
          <p className="answer" aria-live="polite">{dir.hit ? DIRS[dir.hit][1] : dir.spin ? '…' : <span className="muted small">方向</span>}</p>
          <button type="button" className="btn" disabled={busy} onClick={spinDir}><Compass size={17} />只轉方向</button>
        </div>
      </div>
      <button type="button" className="btn primary big" disabled={busy || !pool.length} onClick={() => { spinNum(); spinDir(); }}>一起轉</button>
      {queue && (
        <div className="inset stack">
          {mode === 'dead' && <span className="small muted">從 {num.hit} 號的{dir.hit === '順' ? '下' : '上'}一位存活玩家開始</span>}
          <span className="small">{queue.join(' → ')}</span>
          <button type="button" className="btn on" onClick={() => { setQueue(queue); go('timer'); }}><ListOrdered size={17} />帶進計時器的發言順序</button>
        </div>
      )}
    </section>
  );
}
