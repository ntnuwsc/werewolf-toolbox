import { useEffect, useRef, useState } from 'react';
import { Compass, Dices, ListOrdered } from 'lucide-react';
import GameBar from '../components/GameBar';
import { set, useStore } from '../lib/store';
import { aliveOf, isAlive, seatsOf, upOf } from '../lib/game';
import { buildQueue, setQueue } from '../lib/timer';
import { playSound, vibrate } from '../lib/sound';
import { go } from '../lib/route';

const SPIN = 3200;
const rand = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function Wheel({ items, turn, spinning, label, big }) {
  const n = items.length;
  const pt = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]; };
  return (
    <div className="wheel" role="img" aria-label={label}>
      <svg viewBox="0 0 100 100"><g style={{ transformOrigin: '50px 50px', transform: `rotate(${turn}deg)`, transition: spinning && !still() ? `transform ${SPIN}ms cubic-bezier(.15,.9,.2,1)` : 'none' }}>
        {n === 1 && <circle className="a" cx="50" cy="50" r="48" />}
        {items.map((it, i) => {
          const w = 360 / n;
          const [x1, y1] = pt(i * w, 48); const [x2, y2] = pt((i + 1) * w, 48); const [tx, ty] = pt((i + 0.5) * w, big ? (n > 12 ? 40 : 37) : 25);
          return (
            <g key={it}>
              {n > 1 && <path className={n % 2 && i === n - 1 ? 'c' : i % 2 ? 'b' : 'a'} d={`M50 50 L${x1} ${y1} A48 48 0 ${w > 180 ? 1 : 0} 1 ${x2} ${y2} Z`} />}
              <text x={tx} y={ty} fontSize={big ? (n > 14 ? 7 : 9) : 12} transform={`rotate(${(i + 0.5) * w} ${tx} ${ty})`}>{it}</text>
            </g>
          );
        })}
      </g></svg>
    </div>
  );
}

// 轉到第 index 格的正中間，不會停在分界線上
const stopAt = (from, index, n) => { const w = 360 / n; const stop = 360 - (index + 0.5) * w; return from + 1800 + (((stop - (from % 360)) % 360) + 360) % 360; };

export default function WheelPage() {
  const g = useStore('game');
  const prefs = useStore('prefs');
  const [num, setNum] = useState({ turn: 0, spin: false, hit: null });
  const [dir, setDir] = useState({ turn: 270, spin: false, hit: null });
  const [own, setOwn] = useState(null);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const all = seatsOf(g);
  const pools = {
    all: ['全部', all], alive: ['存活', aliveOf(g)], up: ['警上', upOf(g).filter((s) => isAlive(g, s))], tied: ['平票', g.tied.filter((s) => isAlive(g, s))],
    own: ['自選', (own || aliveOf(g)).filter((s) => s <= g.seats)]
  };
  const mode = pools[prefs.wheel] && (prefs.wheel === 'own' || pools[prefs.wheel][1].length) ? prefs.wheel : 'alive';
  const pool = pools[mode][1];
  const busy = num.spin || dir.spin;
  const choose = (k) => { set({ prefs: { ...prefs, wheel: k } }); setNum((x) => ({ ...x, hit: null })); };
  const toggle = (s) => { const now = pools.own[1]; setOwn(now.includes(s) ? now.filter((x) => x !== s) : [...now, s].sort((a, b) => a - b)); setNum((x) => ({ ...x, hit: null })); };

  const spin = (setter, state, n, value) => {
    const i = rand(n);
    setter({ turn: stopAt(state.turn, i, n), spin: true, hit: null });
    timers.current.push(setTimeout(() => { setter((x) => ({ ...x, spin: false, hit: value(i) })); playSound(800, 'triangle', 0.25); vibrate(60); }, still() ? 50 : SPIN));
  };
  const spinNum = () => spin(setNum, num, pool.length, (i) => pool[i]);
  const spinDir = () => spin(setDir, dir, 2, (i) => (i ? 'ccw' : 'cw'));
  const queue = num.hit && dir.hit ? buildQueue(pool, num.hit, dir.hit) : null;

  return (
    <>
      <GameBar />
      <section className="card stack" style={{ gap: '1rem' }}>
        <div className="row wrap" style={{ gap: '.35rem' }}>
          {Object.entries(pools).filter(([k, p]) => ['all', 'alive', 'own'].includes(k) || p[1].length).map(([k, [label, seats]]) => <button key={k} type="button" disabled={busy} aria-pressed={mode === k} className={`chip ${mode === k ? 'on' : ''}`} onClick={() => choose(k)}>{label} {seats.length}</button>)}
        </div>
        {mode === 'own' && <div className="row wrap" style={{ gap: '.35rem' }}>{all.map((s) => <button key={s} type="button" disabled={busy} aria-pressed={pool.includes(s)} aria-label={`${s} 號`} className={`chip seat-chip ${pool.includes(s) ? 'on' : ''}`} onClick={() => toggle(s)}>{s}</button>)}</div>}
        <div className="wheels">
          <div className="stack">
            <Wheel big items={pool} turn={num.turn} spinning={num.spin} label="號碼轉盤" />
            <p className="answer" aria-live="polite">{num.hit ? `${num.hit} 號` : num.spin ? '轉動中…' : <span className="muted small">{pool.length} 個號碼</span>}</p>
            <button type="button" className="btn" disabled={busy || !pool.length} onClick={spinNum}><Dices size={17} />只轉號碼</button>
          </div>
          <div className="stack">
            <Wheel items={['順', '逆']} turn={dir.turn} spinning={dir.spin} label="方向轉盤" />
            <p className="answer" aria-live="polite">{dir.hit ? (dir.hit === 'cw' ? '順時針' : '逆時針') : dir.spin ? '…' : <span className="muted small">方向</span>}</p>
            <button type="button" className="btn" disabled={busy} onClick={spinDir}><Compass size={17} />只轉方向</button>
          </div>
        </div>
        <button type="button" className="btn primary big" disabled={busy || !pool.length} onClick={() => { spinNum(); spinDir(); }}>一起轉</button>
        {queue && (
          <div className="inset stack">
            <span className="small">{queue.join(' → ')}</span>
            <button type="button" className="btn on" onClick={() => { setQueue(queue); go('timer'); }}><ListOrdered size={17} />帶進計時器的發言順序</button>
          </div>
        )}
      </section>
    </>
  );
}
