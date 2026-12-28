import { useState } from 'react';
import { UserX } from 'lucide-react';
import { Modal, SeatGrid } from './ui';
import { useStore } from '../lib/store';
import { aliveOf, campAt, CAUSES, list, recordOut, seatsOf } from '../lib/game';
import { canExplode, canonRole } from '../lib/handbook';

// 投票和夜晚以外的出局：自爆、開槍、決鬥、殉情……
export default function OutModal({ preset, onClose }) {
  const g = useStore('game');
  const alive = aliveOf(g);
  const [cause, setCause] = useState(preset?.cause || 'explode');
  const [by, setBy] = useState(preset?.by || null);
  const [targets, setTargets] = useState(preset?.targets || []);
  const [text, setText] = useState('');
  const shots = preset?.shots || (canonRole(g.roles[by]) === '覺醒狼王' ? 2 : 1);
  const max = { explode: 1, shoot: shots, duel: 1 }[cause] || 20;
  const needBy = cause === 'shoot' || cause === 'duel';
  const sub = (s) => g.roles[s] || '';
  const pick = (s) => setTargets((t) => (t.includes(s) ? t.filter((x) => x !== s) : max === 1 ? [s] : t.length < max ? [...t, s] : t));
  const change = (c) => { setCause(c); setTargets([]); setBy(null); };
  // 決鬥：對方是狼人就是對方出局，否則騎士出局。身分沒填時由法官選
  const camp = cause === 'duel' && targets[0] ? campAt(g, targets[0]) : null;
  const [duelOut, setDuelOut] = useState(null);
  const loser = duelOut || (camp ? (camp === 'wolf' ? 'target' : 'by') : null);
  const out = cause === 'duel' ? (targets[0] && by && loser ? [loser === 'target' ? targets[0] : by] : []) : targets;
  const ready = out.length > 0 && (!needBy || by);
  const warn = cause === 'explode' && targets[0] && g.roles[targets[0]] && (campAt(g, targets[0]) !== 'wolf' ? '不是狼人' : !canExplode(g.roles[targets[0]]) ? '依手冊不能自爆' : '');
  return (
    <Modal title="記錄出局" icon={<UserX size={20} className="danger" />} onClose={onClose}
      footer={<button type="button" className="btn solid-danger" disabled={!ready} onClick={() => { recordOut({ cause, by, targets: out, text: text.trim() }); onClose(); }}>{ready ? `${list(out)}出局` : '請選擇玩家'}</button>}>
      {!preset && <div className="row wrap" style={{ gap: '.35rem' }}>{Object.entries(CAUSES).map(([k, l]) => <button key={k} type="button" aria-pressed={cause === k} className={`chip ${cause === k ? 'on' : ''}`} onClick={() => change(k)}>{l}</button>)}</div>}
      {needBy && !preset && <><span className="bold">{cause === 'duel' ? '騎士是幾號' : '開槍的人是幾號'}</span><SeatGrid seats={cause === 'duel' ? alive : seatsOf(g)} selected={by} onPick={(s) => { setBy(s); setTargets([]); setDuelOut(null); }} sub={sub} /></>}
      {(!needBy || by) && <><span className="bold">{{ explode: '誰自爆', shoot: `帶走誰${shots > 1 ? `（最多 ${shots} 人）` : ''}`, duel: '和誰決鬥' }[cause] || '誰出局'}</span>
        <SeatGrid seats={alive.filter((s) => !needBy || s !== by)} selected={targets} tone="red" onPick={(s) => { pick(s); setDuelOut(null); }} sub={sub} /></>}
      {cause === 'duel' && targets[0] && by && <div className="row">{[['target', `${targets[0]} 號出局`], ['by', `騎士 ${by} 號出局`]].map(([k, l]) => <button key={k} type="button" aria-pressed={loser === k} className={`btn grow ${loser === k ? 'on' : ''}`} onClick={() => setDuelOut(k)}>{l}</button>)}</div>}
      {warn && <p className="warn small bold">{targets[0]} 號（{g.roles[targets[0]]}）{warn}，確認無誤再記錄。</p>}
      {cause === 'other' && <input className="field" maxLength={40} placeholder="原因（選填）" aria-label="原因" value={text} onChange={(e) => setText(e.target.value)} />}
    </Modal>
  );
}
