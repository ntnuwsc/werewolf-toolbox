import { useEffect, useRef, useState } from 'react';
import { playSound, vibrate } from '../lib/sound';

const SPIN = 3200;
const rand = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// 轉到第 index 格的正中間，不會停在分界線上
const stopAt = (from, index, n) => { const stop = 360 - (index + 0.5) * (360 / n); return from + 1800 + (((stop - (from % 360)) % 360) + 360) % 360; };

// 一個轉盤的轉動狀態。hit 是抽中的內容
export function useSpin(turn = 0) {
  const [state, setState] = useState({ turn, spin: false, hit: null });
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    ...state,
    clear: () => setState((x) => ({ ...x, hit: null })),
    spinTo: (items) => {
      const i = rand(items.length);
      setState((x) => ({ turn: stopAt(x.turn, i, items.length), spin: true, hit: null }));
      timer.current = setTimeout(() => { setState((x) => ({ ...x, spin: false, hit: items[i] })); playSound(800, 'triangle', 0.25); vibrate(60); }, still() ? 50 : SPIN);
    }
  };
}

const MANY = 30; // 超過這個數量字太小，轉盤上不寫字，只在下方顯示結果

export default function Wheel({ items, turn, spinning, label }) {
  const n = items.length;
  const w = 360 / (n || 1);
  const pt = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]; };
  const short = items.every((it) => String(it).length <= 2);
  const text = (it, i) => {
    const mid = (i + 0.5) * w;
    if (short) {
      const [x, y] = pt(mid, n === 2 ? 25 : n > 12 ? 40 : 37);
      return <text x={x} y={y} fontSize={n === 2 ? 12 : n > 14 ? 7 : 9} transform={`rotate(${mid} ${x} ${y})`}>{it}</text>;
    }
    // 長的文字沿著半徑寫，太長就截斷
    const word = String(it).length > 9 ? `${String(it).slice(0, 8)}…` : String(it);
    const [x, y] = pt(mid, 45.5);
    const size = Math.min(7, 36 / word.length, n > 2 ? 0.62 * w : 7);
    return <text x={x} y={y} fontSize={size} style={{ textAnchor: 'end' }} transform={`rotate(${mid - 90} ${x} ${y})`}>{word}</text>;
  };
  return (
    <div className="wheel" role="img" aria-label={label}>
      <svg viewBox="0 0 100 100"><g style={{ transformOrigin: '50px 50px', transform: `rotate(${turn}deg)`, transition: spinning && !still() ? `transform ${SPIN}ms cubic-bezier(.15,.9,.2,1)` : 'none' }}>
        {n < 2 && <circle className={n ? 'a' : 'b'} cx="50" cy="50" r="48" />}
        {items.map((it, i) => {
          const [x1, y1] = pt(i * w, 48); const [x2, y2] = pt((i + 1) * w, 48);
          return (
            <g key={i}>
              {n > 1 && <path style={n > MANY ? { strokeWidth: 0.4 } : undefined} className={n % 2 && i === n - 1 ? 'c' : i % 2 ? 'b' : 'a'} d={`M50 50 L${x1} ${y1} A48 48 0 ${w > 180 ? 1 : 0} 1 ${x2} ${y2} Z`} />}
              {n <= MANY && text(it, i)}
            </g>
          );
        })}
      </g></svg>
    </div>
  );
}
