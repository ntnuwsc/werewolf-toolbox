import { useEffect, useRef, useState } from 'react';
import { Award, BookOpen, Check, Flag, History, IdCard, MoonStar, Play, Sheet, StickyNote, TimerReset, Trash2, Undo2, UserX, Vote } from 'lucide-react';
import ExtraModal from '../components/ExtraModal';
import GameBar, { BoardPicker, changeBoard } from '../components/GameBar';
import AmbienceControl from '../components/AmbienceControl';
import IdentityModal from '../components/IdentityModal';
import NightWizardModal from '../components/NightWizardModal';
import OutModal from '../components/OutModal';
import ReportView from '../components/ReportView';
import ShareGame from '../components/ShareGame';
import SheetModal from '../components/SheetModal';
import { DayVoteModal, ElectionModal } from '../components/VoteModals';
import { Modal, RoleText, SeatGrid } from '../components/ui';
import { edit, get, say, set, undo as undoStep, useStore, ask } from '../lib/store';
import { addNote, aliveOf, extraText, extraToday, reminders, boardOf, campAt, canJudge, cardsLeft, dropGun, enterNight, finishNight, inherit, isAlive, learnedOf, list, missingRoles, moveBadge, newGame, PHASE, revive, saveVote, seatsOf, setRole, start, suggestWinner, thirdAlive, winRules } from '../lib/game';
import { boardRoles, CAMP, CAMP_ORDER, campOf, canonRole, roleInfo, roleLink, useHandbook } from '../lib/handbook';
import { buildRecord, buildReport, timeline, WINNER } from '../lib/report';
import { encodeGame } from '../lib/share';
import { buildTable } from '../lib/table';
import { flush, resend, SYNC } from '../lib/sheet';
import { pauseTimer } from '../lib/timer';
import { go } from '../lib/route';

function RoleModal({ role, onClose }) {
  const info = roleInfo(role);
  return (
    <Modal title={role} onClose={onClose} z={170}>
      {info ? <><span className="small bold" style={{ color: CAMP[info.camp].color }}>{CAMP[info.camp].label}</span><RoleText text={info.text} />{info.notes.length > 0 && <ul className="list">{info.notes.map((n) => (typeof n === 'string' ? <li key={n}>{n}</li> : <li key={n.t}>{n.t}<ul className="list">{(n.sub || []).map((x) => <li key={x}>{x}</li>)}</ul></li>))}</ul>}<a className="small" href={roleLink(role)} target="_blank" rel="noreferrer">在手冊看完整說明</a></> : <p>手冊沒有這個角色。</p>}
    </Modal>
  );
}

// 選版型的按鈕：不用先打開上面的設定
function BoardRow({ hint }) {
  const g = useStore('game');
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="list-btn" onClick={() => setOpen(true)}><span className="row"><BookOpen size={18} />{g.board || '選擇版型'}</span><small>{g.board ? '更換' : hint}</small></button>
      {open && <BoardPicker value={g.board} onPick={changeBoard} onClose={() => setOpen(false)} />}
    </>
  );
}

// 分出勝負時提醒。不自動結束，因為可能還要開槍，或有第三方，由上帝確認
function VerdictAlert({ show }) {
  const g = useStore('game');
  const tip = suggestWinner(g);
  const on = Boolean(tip) && g.calm !== tip.key;
  const box = useRef(null);
  useEffect(() => { if (on) box.current?.scrollIntoView({ block: 'center' }); }, [on, tip?.key]);
  if (!on) {
    const blank = Object.keys(g.out).filter((s) => !g.roles[s]);
    return !tip && blank.length > 0 && !canJudge(g) ? <div className="inset row between small"><span>{list(blank)}出局了，還沒填身分，分出勝負時沒辦法提醒。</span><button type="button" className="btn sm" style={{ flex: 'none' }} onClick={() => show('identity')}>填身分</button></div> : null;
  }
  return (
    <div className="alert" role="status" ref={box}>
      <span className="bold warn">可能已經分出勝負：{tip.reason}{tip.winner ? `，${WINNER[tip.winner]}` : ''}</span>
      {(tip.notes.length > 0 || winRules(g).length > 0) && <ul className="list small">{[...tip.notes, ...winRules(g)].map((n) => <li key={n}>{n}</li>)}</ul>}
      <div className="row"><button type="button" className="btn grow" onClick={() => edit((x) => { x.calm = tip.key; })}>還沒，繼續</button><button type="button" className="btn primary grow" onClick={() => show('finish')}><Flag size={16} />確認勝負</button></div>
    </div>
  );
}

function Setup({ show }) {
  const g = useStore('game');
  const filled = g.seats - missingRoles(g).length;
  return (
    <section className="card stack">
      <h2>開始記錄這一局</h2>
      <BoardRow hint="選了才會照手冊的夜間順序" />
      <div className="row between wrap"><span className="bold">勝負規則</span><span className="row">{[['edge', '屠邊'], ['all_kill', '屠城']].map(([k, l]) => <button key={k} type="button" aria-pressed={g.winRule === k} className={`btn sm ${g.winRule === k ? 'on' : ''}`} onClick={() => edit((x) => { x.winRule = k; })}>{l}</button>)}</span></div>
      <label className="check"><input type="checkbox" checked={g.sheriff} onChange={(e) => edit((x) => { x.sheriff = e.target.checked; })} />有警長競選</label>
      <button type="button" className="list-btn" onClick={() => show('identity')}><span className="row"><IdCard size={18} />身分</span><small>{filled ? `已填 ${filled}/${g.seats}` : '可以先填，也可以第一晚邊叫邊填'}</small></button>
      <button type="button" className="btn primary big" onClick={start}><Play size={18} />開始，進入第 1 夜</button>
    </section>
  );
}

function NightCard({ show }) {
  const g = useStore('game');
  const [out, setOut] = useState([]);
  const [quick, setQuick] = useState(false);
  const election = g.sheriff && !g.sheriffDone;
  return (
    <section className="card stack">
      <h2 className="row"><MoonStar size={19} />第 {g.day} 夜</h2>
      {!g.board && <BoardRow hint="選了才會照手冊的夜間順序" />}
      <button type="button" className="btn primary big" onClick={() => show('night')}>{Object.keys(g.night).length ? '繼續夜間流程' : '照夜間順序記錄'}</button>
      <button type="button" className="btn" aria-expanded={quick} onClick={() => setQuick(!quick)}>不記夜晚行動，只填誰出局</button>
      {quick && (
        <div className="inset stack">
          <SeatGrid seats={seatsOf(g)} selected={out} tone="red" disabled={(s) => (isAlive(g, s) ? '' : '已出局')} sub={(s) => g.roles[s] || ''} onPick={(s) => setOut(out.includes(s) ? out.filter((x) => x !== s) : [...out, s].sort((a, b) => a - b))} />
          <button type="button" className="btn on" onClick={() => finishNight({ casualties: out })}>{out.length ? `${list(out)}出局` : '平安夜'}，{election ? '進入警長競選' : '天亮'}</button>
        </div>
      )}
      <div className="inset"><AmbienceControl /></div>
    </section>
  );
}

// 出局後要處理的事。charm：殉情；bind：尋香魅影綁定；heir：覺醒孤獨少女；其他是開槍
const AFTER = { charm: ['記錄殉情', '沒有殉情'], bind: ['記錄跟隨出局', '沒有跟隨出局'], heir: ['確認', '沒有發生'] };
function GunAlert({ gun, show }) {
  const [yes, no] = AFTER[gun.kind] || ['記錄開槍', '沒有開槍'];
  const act = () => (gun.kind === 'heir' ? inherit(gun) : show('out', gun.kind ? { cause: gun.kind === 'bind' ? 'follow' : 'charm', targets: [gun.target] } : { cause: 'shoot', by: gun.seat, shots: gun.shots }));
  return (
    <div className="alert">
      <span className="bold">{gun.seat} 號（{gun.role}）{gun.why}</span>
      <div className="row wrap">
        {gun.can !== false && <button type="button" className="btn sm primary" onClick={act}>{yes}</button>}
        <button type="button" className="btn sm" onClick={() => dropGun(gun, gun.can === false || gun.kind === 'charm' ? null : gun.kind === 'bind' ? `${gun.target} 號沒有跟隨出局` : gun.kind === 'heir' ? null : `${gun.seat} 號沒有開槍`)}>{gun.can === false ? '知道了' : no}</button>
      </div>
    </div>
  );
}

function DayCard({ show }) {
  const g = useStore('game');
  const [badge, setBadge] = useState(null);
  const [skip, setSkip] = useState(false);
  const election = Boolean(g.pending);
  const badgeOut = g.sheriffSeat && !isAlive(g, g.sheriffSeat);
  const tips = reminders(g);
  const extra = extraToday(g);
  const blocked = election || badgeOut || g.guns.length > 0;
  return (
    <section className="card stack">
      <h2>第 {g.day} 天</h2>
      {tips.length > 0 && <div className="inset stack" style={{ gap: '.3rem' }}><span className="bold small">今天要記得（只有上帝看）</span><ul className="list small">{tips.map((t) => <li key={t}>{t}</li>)}</ul></div>}
      {g.guns.map((x) => <GunAlert key={`${x.seat}${x.kind || ''}`} gun={x} show={show} />)}
      {badgeOut && (
        <div className="alert"><span className="bold">{g.sheriffSeat} 號是警長，警徽要怎麼處理？</span>
          <SeatGrid seats={aliveOf(g)} selected={badge} tone="yellow" onPick={setBadge} />
          <div className="row"><button type="button" className="btn sm primary" disabled={!badge} onClick={() => { moveBadge(badge); setBadge(null); }}>{badge ? `移交給 ${badge} 號` : '選擇要移交的人'}</button><button type="button" className="btn sm" onClick={() => moveBadge(null)}>撕毀警徽</button></div></div>
      )}
      {election
        ? <button type="button" className="btn primary big" onClick={() => show('election')}><Award size={18} />警長競選</button>
        : !g.dayClosed && <button type="button" className="btn primary big" onClick={() => show('vote')}><Vote size={18} />{g.vote.pk ? '放逐 PK 投票' : '放逐投票'}</button>}
      {g.dayClosed && <p className="ok small bold row"><Check size={16} />今天的投票階段已結束</p>}
      <div className="row"><button type="button" className="btn grow" onClick={() => show('out')}><UserX size={17} />其他出局</button><button type="button" className="btn grow" onClick={() => show('note')}><StickyNote size={17} />加備註</button></div>
      <button type="button" className="btn" onClick={() => show('extra')}><TimerReset size={17} />{Object.keys(extra).length ? `今天加時：${extraText(extra)}` : '記加時'}</button>
      <button type="button" className={`btn ${g.dayClosed && !blocked ? 'primary big' : ''}`} disabled={blocked} onClick={() => (g.dayClosed ? enterNight() : setSkip(true))}><MoonStar size={17} />入夜</button>
      {blocked && <p className="muted small">{election ? '警長競選結束後才能入夜。' : '先處理上面的事項，才能入夜。'}</p>}
      {skip && <Modal title="今天還沒有票型" onClose={() => setSkip(false)} footer={<><button type="button" className="btn" onClick={() => { setSkip(false); saveVote(null); enterNight(); }}>今天沒有投票，入夜</button><button type="button" className="btn primary" onClick={() => { setSkip(false); show('vote'); }}>去記錄投票</button></>}><p>票型是復盤的必填內容。確定今天沒有放逐投票嗎？</p></Modal>}
    </section>
  );
}

function FinishModal({ onClose, show }) {
  const g = useStore('game');
  const sheet = useStore('sheet');
  const tip = suggestWinner(g);
  // 有第三方存活，或版型另外寫了獲勝條件時，不先幫上帝選，只列出條件
  const rules = winRules(g);
  const others = thirdAlive(g);
  const unsure = rules.length > 0 || others.length > 0 || Boolean(tip && !tip.winner);
  const [winner, setWinner] = useState(unsure ? null : tip?.winner || null);
  const [reason, setReason] = useState(unsure ? '' : tip?.reason || '');
  const [keep, setKeep] = useState(sheet.auto);
  const missing = missingRoles(g);
  const odd = seatsOf(g).filter((s) => g.roles[s] && campOf(g.roles[s]) === 'variable');
  const third = seatsOf(g).some((s) => campAt(g, s) === 'third');
  const finish = () => {
    pauseTimer();
    edit((x) => { x.result = { winner, reason: reason.trim(), at: Date.now() }; x.phase = 'over'; x.guns = []; }, '結束對局');
    const done = get().game;
    const item = { id: done.id, at: done.startedAt, board: done.board || '自訂配置', winner, share: encodeGame(done), blocks: buildReport(done), table: buildTable(done), record: buildRecord(done), sync: keep && sheet.url ? 'wait' : 'off' };
    set({ history: [item, ...get().history.filter((h) => h.id !== done.id)].slice(0, 50), sheet: { ...get().sheet, voids: get().sheet.voids.filter((x) => x !== done.id) } });
    flush();
    onClose();
  };
  return (
    <Modal title="結束這一局" icon={<Flag size={20} />} onClose={onClose} footer={<button type="button" className="btn primary" disabled={!winner || missing.length > 0} onClick={finish}>完成復盤記錄</button>}>
      {missing.length > 0 && <div className="alert"><span className="bold warn">還有 {missing.length} 人沒填身分：{list(missing)}</span><button type="button" className="btn sm primary" onClick={() => show('identity', { back: 'finish' })}>填身分</button></div>}
      <span className="bold">哪一方獲勝</span>
      <div className="row wrap">{Object.entries(WINNER).filter(([k]) => k !== 'third' || third || unsure || !g.board).map(([k, l]) => <button key={k} type="button" aria-pressed={winner === k} className={`btn grow ${winner === k ? 'on' : ''}`} onClick={() => setWinner(k)}>{l.replace('陣營獲勝', '')}</button>)}</div>
      {tip && !unsure && <p className="muted small">依目前存活推算：{WINNER[tip.winner]}（{tip.reason}）</p>}
      {unsure && <div className="inset stack small" style={{ gap: '.3rem' }}>{tip && <span>{tip.reason}。</span>}{tip ? tip.notes.map((n) => <span key={n} className="bold">{n}</span>) : others.length > 0 && <span className="bold">第三方還存活：{others.map((s) => `${s} 號${g.roles[s]}`).join('、')}</span>}{rules.length > 0 ? <ul className="list">{rules.map((n) => <li key={n}>{n}</li>)}</ul> : <span>請依角色說明判斷誰獲勝。</span>}</div>}
      <label className="stack"><span className="bold">原因（選填）</span><input className="field" maxLength={40} placeholder="例如：平民全部出局" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      {odd.map((s) => <div key={s} className="stack"><span className="bold small">{s} 號{g.roles[s]}最後的陣營</span><div className="row wrap" style={{ gap: '.35rem' }}>{CAMP_ORDER.filter((c) => c !== 'god').map((c) => <button key={c} type="button" aria-pressed={campAt(g, s) === c} className={`chip ${campAt(g, s) === c ? 'on' : ''}`} onClick={() => edit((x) => { x.camps[s] = c; })}>{c === 'variable' ? '未定（不算輸贏）' : c === 'villager' ? '好人' : CAMP[c].short}</button>)}</div></div>)}
      {sheet.url ? <label className="check small"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />存進社團試算表（測試的局可以取消）</label> : <p className="muted small">這台裝置還沒連接社團試算表，這局會先存在這台裝置，之後可以補存。</p>}
    </Modal>
  );
}

function SyncLine({ item, show }) {
  const { url } = useStore('sheet');
  if (!item) return null;
  return (
    <div className="row between wrap">
      <span className={`small bold ${item.sync === 'saved' ? 'ok' : item.sync === 'fail' ? 'warn' : 'muted'}`}>{SYNC[item.sync]}{item.sync === 'fail' && item.error ? `（${item.error}）` : ''}</span>
      {item.sync !== 'saved' && (url ? <button type="button" className="btn sm" onClick={() => resend(item.id)}>{item.sync === 'off' ? '存進試算表' : '再試一次'}</button> : <button type="button" className="btn sm" onClick={() => show('sheet')}>連接試算表</button>)}
    </div>
  );
}

function OverCard({ show }) {
  const g = useStore('game');
  const item = useStore('history').find((h) => h.id === g.id);
  return (
    <section className="card stack">
      <h2>{WINNER[g.result.winner]}</h2>
      <SyncLine item={item} show={show} />
      <ShareGame code={encodeGame(g)} />
      <ReportView blocks={buildReport(g)} table={buildTable(g)} name={`復盤_${g.board || '自訂配置'}`} />
      <button type="button" className="btn big" onClick={async () => { if (await ask('開新的一局？這局已經留在「過往復盤」。')) newGame(); }}>開新的一局</button>
    </section>
  );
}

function HistoryView({ show, open }) {
  const history = useStore('history');
  const item = history.find((h) => h.id === open);
  if (item) return (
    <section className="card stack">
      <div className="row between"><h2>{item.board}</h2><button type="button" className="btn sm" onClick={() => go('record', 'history')}>回到清單</button></div>
      <SyncLine item={item} show={show} />
      <ShareGame code={item.share} />
      <ReportView blocks={item.blocks} table={item.table} name={`復盤_${item.board}`} />
      <button type="button" className="btn sm danger" onClick={async () => { if (await ask('從這台裝置刪除這份復盤？試算表的資料不受影響。')) { set({ history: history.filter((h) => h !== item) }); go('record', 'history'); } }}><Trash2 size={15} />從這台裝置刪除</button>
    </section>
  );
  return (
    <section className="card stack">
      <div className="row between"><h2>過往復盤</h2><button type="button" className="btn sm" onClick={() => go('record')}>回到這一局</button></div>
      {history.map((h) => <button key={h.id} type="button" className="list-btn" onClick={() => go('record', h.id)}><span>{h.board}<br /><small>{new Date(h.at).toLocaleDateString('zh-TW')}・{WINNER[h.winner]}</small></span><small>{SYNC[h.sync]}</small></button>)}
      {!history.length && <p className="muted small">結束一局後，復盤會留在這裡，最多 50 局。</p>}
    </section>
  );
}

function NoteModal({ onClose }) {
  const [text, setText] = useState('');
  return <Modal title="加備註" icon={<StickyNote size={19} />} onClose={onClose} footer={<button type="button" className="btn primary" disabled={!text.trim()} onClick={() => { addNote(text.trim()); onClose(); }}>加入</button>}><textarea className="field" rows={3} maxLength={200} aria-label="備註" placeholder="例如：5 號跳預言家，報 8 號查殺" value={text} onChange={(e) => setText(e.target.value)} /></Modal>;
}

export default function RecordPage({ sub }) {
  useHandbook();
  const g = useStore('game');
  const steps = useStore('undo');
  const sheet = useStore('sheet');
  const [modal, setModal] = useState(null);
  const [role, setRoleView] = useState(null);
  const show = (name, data = {}) => setModal({ name, ...data });
  const close = () => setModal(null);
  const undo = () => {
    // 復原「結束對局」時，過往復盤和試算表的那一局也要一起收回
    const over = g.phase === 'over' && get().history.find((h) => h.id === g.id);
    const label = undoStep();
    if (over) {
      set({ history: get().history.filter((h) => h.id !== g.id), sheet: { ...get().sheet, voids: over.sync === 'off' ? get().sheet.voids : [...get().sheet.voids, g.id] } });
      flush();
    }
    if (label) say(`已復原：${label}`);
  };
  const board = boardOf(g);
  const active = g.phase === 'night' || g.phase === 'day';
  // 夜間流程沿用輔助程式的格式
  const nightState = {
    draftRoles: g.roles, playerStatus: Object.fromEntries(seatsOf(g).map((s) => [s, { isAlive: isAlive(g, s) }])), playerDualRoles: {}, used: { ...g.used, learned: learnedOf(g) ? { 機械狼: learnedOf(g) } : {}, outs: g.out }, totalSeats: g.seats,
    seatCamps: g.camps, roleCamps: {}, isDualRole: false, dayNumber: g.day, boardName: g.board, boardConfig: board ? boardRoles(board) : Object.values(g.roles),
    enableSheriff: g.sheriff, sheriffElectionDone: g.sheriffDone,
    round: [...String(g.id)].map((c) => c.charCodeAt(0).toString(16)).reverse().join(''), // 尋香魅影隨機抽隊友用，同一局結果固定
    voteHistory: g.votes.map((v) => ({ ...v, title: `第 ${v.day} 天 ${v.name}` }))
  };
  const events = timeline(g);
  return (
    <>
      <GameBar />
      {sub ? <HistoryView show={show} open={sub} /> : (
        <>
          {g.phase === 'setup' && <Setup show={show} />}
          {active && <VerdictAlert show={show} />}
          {g.phase === 'night' && <NightCard key={g.day} show={show} />}
          {g.phase === 'day' && <DayCard key={g.day} show={show} />}
          {g.phase === 'over' && <OverCard show={show} />}
          {active && (
            <section className="card stack">
              <div className="row between"><h2>座位</h2><button type="button" className="btn sm" onClick={() => show('identity')}><IdCard size={15} />身分 {g.seats - missingRoles(g).length}/{g.seats}</button></div>
              <SeatGrid seats={seatsOf(g)} selected={g.sheriffSeat} tone="yellow" sub={(s) => `${isAlive(g, s) ? '' : '✕ '}${g.roles[s] || g.names[s] || '—'}`} onPick={(s) => show('seat', { seat: s })} />
              {g.sheriffSeat && <p className="muted small">黃框是警長</p>}
            </section>
          )}
          {steps.length > 0 && g.phase !== 'setup' && <button type="button" className="btn" onClick={undo}><Undo2 size={17} />復原：{steps.at(-1).label}</button>}
          {active && events.length > 0 && <section className="card stack"><h2>紀錄</h2>{events.map((e, i) => <div key={i} className="stack" style={{ gap: '.25rem' }}><b className="small muted">{e.title}</b><ul className="list">{e.items.map((t, k) => <li key={k}>{t}</li>)}</ul></div>)}</section>}
          {active && <button type="button" className="btn danger" onClick={() => show('finish')}><Flag size={17} />結束這一局</button>}
          <div className="row"><button type="button" className="btn grow" onClick={() => go('record', 'history')}><History size={17} />過往復盤</button><button type="button" className="btn grow" onClick={() => show('sheet')}><Sheet size={17} />{sheet.url ? '試算表已連接' : '連接試算表'}</button></div>
        </>
      )}

      {modal?.name === 'identity' && <IdentityModal onClose={() => (modal.back ? show(modal.back) : close())} />}
      {modal?.name === 'night' && <NightWizardModal state={nightState} night={g.night} onChange={(n) => edit((x) => { x.night = n; })} onClose={close} onFinish={(d) => { finishNight(d); close(); }} onRole={setRoleView} onAssign={setRole} cardsLeft={cardsLeft(g)} />}
      {modal?.name === 'election' && <ElectionModal onClose={close} />}
      {modal?.name === 'vote' && <DayVoteModal onClose={close} />}
      {modal?.name === 'out' && <OutModal preset={modal.cause ? modal : null} onClose={close} />}
      {modal?.name === 'extra' && <ExtraModal onClose={close} />}
      {modal?.name === 'note' && <NoteModal onClose={close} />}
      {modal?.name === 'sheet' && <SheetModal onClose={close} />}
      {modal?.name === 'finish' && <FinishModal onClose={close} show={show} />}
      {modal?.name === 'seat' && (
        <Modal title={`${modal.seat} 號 ${g.names[modal.seat] || ''}`} onClose={close}>
          <p>{g.roles[modal.seat] || '還沒填身分'}・{isAlive(g, modal.seat) ? '存活' : '已出局'}{g.sheriffSeat === modal.seat ? '・警長' : ''}</p>
          {g.roles[modal.seat] && <button type="button" className="btn" onClick={() => setRoleView(canonRole(g.roles[modal.seat]))}>查技能</button>}
          {isAlive(g, modal.seat) ? g.phase === 'day' && <button type="button" className="btn danger" onClick={() => show('out', { cause: 'other', targets: [modal.seat] })}>記錄出局</button>
            : <button type="button" className="btn" onClick={() => { revive(modal.seat); close(); }}>恢復存活</button>}
        </Modal>
      )}
      {role && <RoleModal role={role} onClose={() => setRoleView(null)} />}
    </>
  );
}
