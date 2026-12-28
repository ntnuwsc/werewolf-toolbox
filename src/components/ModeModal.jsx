import { useState } from 'react';
import { NotebookPen, ScrollText } from 'lucide-react';
import { Modal } from './ui';
import { useStore } from '../lib/store';
import { MODES, setMode } from '../lib/mode';
import { go } from '../lib/route';
import { GROUPS, UPDATES } from '../data/changelog';

const ICON = { player: NotebookPen, judge: ScrollText };

function Choices({ onPick }) {
  const mode = useStore('mode');
  return Object.entries(MODES).map(([k, m]) => {
    const I = ICON[k];
    return <button key={k} type="button" aria-pressed={mode === k} className={`list-btn mode ${mode === k ? 'on' : ''}`} onClick={() => onPick(k)}><I size={24} /><span className="grow">{k === 'player' ? '我是玩家' : '我是上帝'}<br /><small>{m.desc}</small></span></button>;
  });
}

// 第一次打開時的選擇畫面
export const ModeStart = () => (
  <section className="card stack">
    <h2>這一局你是？</h2>
    <Choices onPick={setMode} />
    <p className="muted small">之後會記住，右上角隨時可以換。</p>
  </section>
);
export function ModeModal({ tab, onClose }) {
  const [log, setLog] = useState(false);
  const pick = (k) => { setMode(k); if (!MODES[k].tabs.includes(tab)) go(k === 'player' ? 'notes' : 'record'); onClose(); };
  if (log) return <Modal title="更新日誌" onClose={onClose}>{UPDATES.map((u) => <div key={u.version} className="stack" style={{ gap: '.3rem' }}><b>{u.version}　{u.title}</b><small className="muted">{u.date}</small>{GROUPS.filter(([k]) => u[k]).map(([k, l]) => <div key={k}><small className="bold">{l}</small><ul className="list small">{u[k].map((x) => <li key={x}>{x}</li>)}</ul></div>)}</div>)}</Modal>;
  return (
    <Modal title="切換模式" onClose={onClose}>
      <Choices onPick={pick} />
      <p className="muted small">玩家和上帝各有自己的一局，切換時另一邊的內容會留著。</p>
      <button type="button" className="btn sm plain" onClick={() => setLog(true)}>版本 {UPDATES[0].version}・更新日誌</button>
    </Modal>
  );
}
