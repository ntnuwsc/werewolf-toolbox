import { useState } from 'react';
import { Check, ExternalLink, X } from 'lucide-react';
import Wheel, { useSpin } from './Wheel';
import { BoardPicker } from './GameBar';
import { say, set, useStore } from '../lib/store';
import { pickBoard, recording } from '../lib/game';
import { boardLink, CAMP, CAMP_ORDER, useHandbook } from '../lib/handbook';

// 抽版型。範圍可以用分類選，也可以自己挑幾個；版型都來自手冊
export default function BoardWheel() {
  const book = useHandbook();
  const g = useStore('game');
  const conf = useStore('boardWheel');
  const wheel = useSpin();
  const [adding, setAdding] = useState(false);
  const change = (patch) => { set({ boardWheel: { ...conf, ...patch } }); wheel.clear(); };
  const cats = book.categories.filter((c) => book.boards.some((b) => b.category.includes(c)));
  // 手冊改名或移除的版型自動略過
  const wide = conf.mode === 'own' ? book.boards.filter((b) => conf.own.includes(b.name)) : book.boards.filter((b) => !conf.cats.length || b.category.some((c) => conf.cats.includes(c)));
  const pool = wide.filter((b) => !conf.skip.includes(b.name));
  const names = pool.map((b) => b.name);
  const skipped = wide.length - pool.length;
  const hit = book.boards.find((b) => b.name === wheel.hit);
  const toggle = (c) => change({ cats: conf.cats.includes(c) ? conf.cats.filter((x) => x !== c) : [...conf.cats, c] });
  return (
    <section className="card stack" style={{ gap: '1rem' }}>
      <div className="row">{[['cat', '依分類'], ['own', '自己挑']].map(([k, l]) => <button key={k} type="button" disabled={wheel.spin} aria-pressed={conf.mode === k} className={`btn sm grow ${conf.mode === k ? 'on' : ''}`} onClick={() => change({ mode: k })}>{l}</button>)}</div>
      {conf.mode === 'cat' ? (
        <div className="row wrap" style={{ gap: '.35rem' }}>
          <button type="button" disabled={wheel.spin} aria-pressed={!conf.cats.length} className={`chip ${conf.cats.length ? '' : 'on'}`} onClick={() => change({ cats: [] })}>全部 {book.boards.length}</button>
          {cats.map((c) => <button key={c} type="button" disabled={wheel.spin} aria-pressed={conf.cats.includes(c)} className={`chip ${conf.cats.includes(c) ? 'on' : ''}`} onClick={() => toggle(c)}>{c} {book.boards.filter((b) => b.category.includes(c)).length}</button>)}
        </div>
      ) : (
        <div className="row wrap" style={{ gap: '.35rem' }}>
          {wide.map((b) => <button key={b.name} type="button" disabled={wheel.spin} className="chip" aria-label={`移除 ${b.name}`} onClick={() => change({ own: conf.own.filter((x) => x !== b.name) })}>{b.name}<X size={14} /></button>)}
          <button type="button" disabled={wheel.spin} className="chip add" onClick={() => setAdding(true)}>＋加版型</button>
        </div>
      )}
      <div className="one-wheel"><Wheel items={names} turn={wheel.turn} spinning={wheel.spin} label="版型轉盤" /></div>
      <p className="answer" aria-live="polite">{hit ? hit.name : wheel.spin ? '轉動中…' : <span className="muted small">{names.length ? `${names.length} 個版型` : conf.mode === 'own' && !wide.length ? '先加幾個版型' : '沒有可以抽的版型'}</span>}</p>
      {hit && (
        <div className="inset stack">
          <span className="small muted">{hit.category.join('、')}・{hit.players} 人</span>
          <p className="small">{CAMP_ORDER.flatMap((c) => (hit.config[c] || []).map(([r, n]) => <span key={c + r} style={{ color: CAMP[c].color, marginRight: '.6rem', display: 'inline-block' }}>{r}{n > 1 && ` ×${n}`}</span>))}</p>
          <button type="button" className="btn on" disabled={recording(g) || g.board === hit.name} onClick={() => { pickBoard(hit.name); say(`這一局用「${hit.name}」`); }}><Check size={17} />{g.board === hit.name ? '這一局已經用這個版型' : '這一局用這個版型'}</button>
          {recording(g) && g.board !== hit.name && <p className="muted small">復盤記錄進行中，不能換版型。</p>}
          <div className="row"><a className="btn sm grow" style={{ textDecoration: 'none' }} href={boardLink(hit.name)} target="_blank" rel="noreferrer"><ExternalLink size={14} />看手冊</a><button type="button" className="btn sm grow" onClick={() => change({ skip: [...conf.skip, hit.name] })}>之後不再抽到</button></div>
        </div>
      )}
      <button type="button" className="btn primary big" disabled={wheel.spin || !names.length} onClick={() => wheel.spinTo(names)}>{hit ? '再抽一次' : '抽版型'}</button>
      {skipped > 0 && <button type="button" className="btn sm plain" disabled={wheel.spin} onClick={() => change({ skip: [] })}>已排除 {skipped} 個，全部放回</button>}
      {adding && <BoardPicker many value={conf.own} onPick={(n) => change({ own: conf.own.includes(n) ? conf.own.filter((x) => x !== n) : [...conf.own, n] })} onClose={() => setAdding(false)} />}
    </section>
  );
}
