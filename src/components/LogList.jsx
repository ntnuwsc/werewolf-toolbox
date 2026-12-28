import { ScrollText } from 'lucide-react';
import { Modal } from './ui';

const groupOf = (e) => (e.phase === 'night' ? `第 ${e.day} 夜` : e.day ? `第 ${e.day} 天` : '開局');

// 對局事件紀錄。法官隨時可以看，玩家要出局或賽後才收得到
export function LogList({ log }) {
  const groups = [];
  log.forEach((e) => { const g = groupOf(e); if (groups.at(-1)?.g !== g) groups.push({ g, list: [] }); groups.at(-1).list.push(e.text); });
  if (!groups.length) return <p className="muted small">還沒有紀錄</p>;
  return groups.map(({ g, list }, i) => <div key={i} className="inset stack" style={{ gap: '.3rem' }}><span className="bold">{g}</span><ul className="list">{list.map((t, k) => <li key={k}>{t}</li>)}</ul></div>);
}

export default function LogModal({ log, onClose }) {
  return <Modal title="事件紀錄" icon={<ScrollText size={20} />} onClose={onClose} z={180}><LogList log={log} /></Modal>;
}
