import { TimerReset } from 'lucide-react';
import { Modal, SeatGrid } from './ui';
import { useStore } from '../lib/store';
import { addExtra, dropExtra, extraToday, isAlive, seatsOf } from '../lib/game';

// 上帝手動記誰加時。用計時器的發言順序時，按 +30 秒就會自動記
export default function ExtraModal({ onClose }) {
  const g = useStore('game');
  const today = extraToday(g);
  const total = (s) => g.extra.filter((x) => x.seat === s).length;
  return (
    <Modal title="記加時" icon={<TimerReset size={20} />} onClose={onClose} footer={<button type="button" className="btn primary" onClick={onClose}>完成</button>}>
      <p className="muted small">點號碼記一次加時。用計時器的發言順序時，按「+30 秒」會自動記。</p>
      <SeatGrid seats={seatsOf(g).filter((s) => isAlive(g, s))} selected={Object.keys(today).map(Number)} tone="yellow" sub={(s) => (total(s) ? `這局 ${total(s)} 次` : '')} onPick={addExtra} />
      {Object.keys(today).length > 0 && <><span className="bold small">今天的加時（點一下減一次）</span><div className="row wrap" style={{ gap: '.4rem' }}>{Object.entries(today).map(([s, n]) => <button key={s} type="button" className="chip" aria-label={`${s} 號減一次加時`} onClick={() => dropExtra(Number(s))}>{s} 號{n > 1 && ` ${n} 次`} ✕</button>)}</div></>}
    </Modal>
  );
}
