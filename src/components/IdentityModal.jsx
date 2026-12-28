import { useState } from 'react';
import { IdCard } from 'lucide-react';
import { Modal } from './ui';
import RolePicker from './RolePicker';
import { edit, useStore } from '../lib/store';
import { cardsLeft, missingRoles, seatsOf, setRole } from '../lib/game';
import { CAMP, campOf } from '../lib/handbook';

// 填每個座位的身分。選好一個就跳到下一個還沒填的
export default function IdentityModal({ onClose }) {
  const g = useStore('game');
  const seats = seatsOf(g);
  const missing = missingRoles(g);
  const [seat, setSeat] = useState(missing[0] || null);
  const [all, setAll] = useState(!g.board);
  const left = Object.entries(cardsLeft(g));
  const pick = (role) => {
    const clear = g.roles[seat] === role;
    setRole(seat, clear ? null : role);
    if (clear) return;
    const rest = missing.filter((s) => s !== seat);
    setSeat(rest.find((s) => s > seat) || rest[0] || null);
  };
  const folk = left.find(([r]) => r === '平民')?.[1] || 0;
  const onlyFolk = folk > 0 && folk === missing.length;
  return (
    <Modal title="身分" icon={<IdCard size={20} />} onClose={onClose} footer={<button type="button" className="btn primary" onClick={onClose}>完成（{seats.length - missing.length}/{seats.length}）</button>}>
      <div className="grid4">{seats.map((s) => {
        const r = g.roles[s];
        return (
          <button key={s} type="button" aria-label={`${s} 號`} aria-pressed={seat === s} className={`tile ${seat === s ? 'on' : ''}`} style={{ minHeight: 58 }} onClick={() => setSeat(seat === s ? null : s)}>
            <span>{s}</span><span className="ellipsis" style={{ fontSize: '.82rem', color: r ? CAMP[campOf(r)].color : 'var(--text-muted)' }}>{r || '—'}</span>
          </button>
        );
      })}</div>
      {onlyFolk && <button type="button" className="btn on" onClick={() => { edit((x) => { missing.forEach((s) => { x.roles[s] = '平民'; }); }); setSeat(null); }}>其餘 {missing.length} 人都是平民</button>}
      {seat ? (
        <div className="inset stack">
          <span className="bold">{seat} 號是</span>
          {!all && <div className="row wrap" style={{ gap: '.4rem' }}>{left.map(([r, n]) => <button key={r} type="button" aria-pressed={g.roles[seat] === r} className={`chip ${g.roles[seat] === r ? 'on' : ''}`} style={{ color: CAMP[campOf(r)].color, minHeight: 40, opacity: n || g.roles[seat] === r ? 1 : 0.4 }} onClick={() => pick(r)}>{r}{n > 1 && ` ×${n}`}</button>)}</div>}
          {all && <RolePicker value={g.roles[seat]} boardRoles={[]} vague={false} onPick={(r) => pick(r || g.roles[seat])} />}
          {g.board && <button type="button" className="btn sm" onClick={() => setAll(!all)}>{all ? '只看這個版型的角色' : '從手冊全部角色選'}</button>}
        </div>
      ) : <p className="muted small">{missing.length ? '點號碼來填身分。' : '身分都填好了。要修改請點號碼。'}</p>}
    </Modal>
  );
}
