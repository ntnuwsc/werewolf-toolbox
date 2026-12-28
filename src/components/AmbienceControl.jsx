import { Volume2, VolumeX } from 'lucide-react';
import { useStore } from '../lib/store';
import { AMBIENCE } from '../lib/sound';
import { play, setAmbience, usePlaying } from '../lib/ambience';

export default function AmbienceControl() {
  const { ambience: a } = useStore('prefs');
  const on = usePlaying();
  return (
    <div className="stack">
      <div className="row between wrap"><span className="bold">夜間環境音</span>
        <button type="button" aria-pressed={on} className={`btn sm ${on ? 'warn' : 'on'}`} onClick={() => play(!on)}>{on ? <VolumeX size={16} /> : <Volume2 size={16} />}{on ? '停止' : '播放'}</button></div>
      <div className="row" style={{ gap: '.35rem' }}>{Object.entries(AMBIENCE).filter(([k]) => k !== 'off').map(([k, l]) => <button key={k} type="button" aria-pressed={a.kind === k} className={`btn sm grow ${a.kind === k ? 'on' : ''}`} onClick={() => setAmbience({ kind: k })}>{l}</button>)}</div>
      <label className="row small"><span style={{ flex: 'none' }}>音量</span><input type="range" min="0.1" max="1" step="0.05" className="grow" value={a.volume} onChange={(e) => setAmbience({ volume: Number(e.target.value) })} /></label>
      <label className="check small"><input type="checkbox" checked={a.auto} onChange={(e) => setAmbience({ auto: e.target.checked })} />復盤記錄入夜時自動播放，天亮自動停</label>
      <p className="muted small">用來蓋掉走動和點手機的聲音。iPhone 沒有聲音時，請關掉靜音模式。</p>
    </div>
  );
}
