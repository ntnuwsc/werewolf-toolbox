import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import Wheel, { useSpin } from './Wheel';
import { ask, set, useStore } from '../lib/store';

const MAX = 60;

// 內容自己打的轉盤。可以存好幾個，例如懲罰、座位、隊名
export default function CustomWheel() {
  const { list, now } = useStore('wheels');
  const me = list.find((w) => w.id === now) || list[0];
  const wheel = useSpin();
  const [text, setText] = useState('');
  const save = (patch) => { set({ wheels: { list: list.map((w) => (w === me ? { ...w, ...patch } : w)), now: me.id } }); };
  const items = (next) => { save({ items: next }); wheel.clear(); };
  // 一次可以加很多個：用頓號、逗號或換行分開
  const add = (e) => {
    e.preventDefault();
    const more = text.split(/[、，,；;\n]+/).map((x) => x.trim().slice(0, 30)).filter(Boolean);
    if (!more.length) return;
    items([...me.items, ...more].slice(0, MAX)); setText('');
  };
  const create = () => { const id = `w${Date.now().toString(36)}`; set({ wheels: { list: [...list, { id, name: `轉盤 ${list.length + 1}`, items: [] }], now: id } }); wheel.clear(); };
  const remove = async () => {
    if (!await ask(`刪除「${me.name || '未命名'}」這個轉盤？`)) return;
    const rest = list.filter((w) => w !== me);
    set({ wheels: { list: rest, now: rest[0].id } }); wheel.clear();
  };
  const dropHit = () => { const i = me.items.indexOf(wheel.hit); items(me.items.filter((_, k) => k !== i)); };
  return (
    <section className="card stack" style={{ gap: '1rem' }}>
      <div className="scroll-x">
        {list.map((w) => <button key={w.id} type="button" disabled={wheel.spin} aria-pressed={w === me} className={`chip ${w === me ? 'on' : ''}`} onClick={() => { set({ wheels: { list, now: w.id } }); wheel.clear(); }}>{w.name || '未命名'}</button>)}
        <button type="button" className="chip add" disabled={wheel.spin || list.length >= 20} onClick={create}>＋新轉盤</button>
      </div>
      <form className="row" onSubmit={add}>
        <input className="field grow" value={text} disabled={wheel.spin} onChange={(e) => setText(e.target.value)} placeholder="輸入內容，用頓號可加多個" aria-label="要加入轉盤的內容" enterKeyHint="done" />
        <button type="submit" className="btn primary" disabled={wheel.spin || !text.trim() || me.items.length >= MAX}><Plus size={17} />加入</button>
      </form>
      {me.items.length > 0 && <div className="row wrap" style={{ gap: '.35rem' }}>{me.items.map((it, i) => <button key={i} type="button" disabled={wheel.spin} className="chip item" aria-label={`移除 ${it}`} onClick={() => items(me.items.filter((_, k) => k !== i))}><span className="ellipsis">{it}</span><X size={14} style={{ flex: 'none' }} /></button>)}</div>}
      <div className="one-wheel"><Wheel items={me.items} turn={wheel.turn} spinning={wheel.spin} label={me.name || '自訂轉盤'} /></div>
      <p className="answer" aria-live="polite">{wheel.hit ?? (wheel.spin ? '轉動中…' : <span className="muted small">{me.items.length ? `${me.items.length} 個項目` : '先加入要抽的內容'}</span>)}</p>
      <button type="button" className="btn primary big" disabled={wheel.spin || !me.items.length} onClick={() => wheel.spinTo(me.items)}>{wheel.hit === null ? '開始轉' : '再轉一次'}</button>
      {wheel.hit !== null && <button type="button" className="btn" onClick={dropHit}>拿掉「{wheel.hit}」</button>}
      <details><summary className="small">轉盤設定</summary>
        <div className="stack" style={{ marginTop: '.5rem' }}>
          <label className="row"><span className="small bold" style={{ flex: 'none' }}>名稱</span><input className="field grow" maxLength={12} value={me.name} onChange={(e) => save({ name: e.target.value })} /></label>
          <div className="row"><button type="button" className="btn sm grow" disabled={wheel.spin || !me.items.length} onClick={async () => { if (await ask('清空這個轉盤的內容？')) items([]); }}>清空內容</button><button type="button" className="btn sm danger grow" disabled={wheel.spin || list.length < 2} onClick={remove}>刪除這個轉盤</button></div>
        </div>
      </details>
    </section>
  );
}
