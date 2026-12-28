import { Award, Vote } from 'lucide-react';
import { Modal, SeatGrid } from './ui';
import VotePanel from './VotePanel';
import { edit, set, get, useStore, ask } from '../lib/store';
import { aliveOf, finishElection, list, saveVote, startPk } from '../lib/game';
import { canonRole } from '../lib/handbook';
import { tally, toRecord } from '../lib/votes';
import { go } from '../lib/route';

const toWheel = (mode, onClose) => { set({ prefs: { ...get().prefs, wheel: mode } }); onClose(); go('wheel'); };
const change = (kind) => (p) => edit((g) => { g[kind] = { ballots: {}, extras: {}, ...g[kind], ...p }; });

export function ElectionModal({ onClose }) {
  const g = useStore('game');
  const { ballots = {}, extras = {}, pk } = g.election;
  const alive = aliveOf(g);
  const running = alive.filter((s) => g.run[s] === 'up');
  const targets = pk || running;
  // 第一輪由警下投票；PK 時台下所有人都可以投
  const voters = alive.filter((s) => !g.revealed[s] && (pk ? !pk.includes(s) : !g.run[s]));
  const result = tally(targets, voters, ballots, extras);
  const tied = result.winners.length > 1;
  const chosen = targets.length === 1 ? targets[0] : result.winners.length === 1 ? result.winners[0] : null;
  const record = () => (result.max ? toRecord('sheriff', Boolean(pk), result, null) : null);
  const next = { up: 'quit', quit: null };
  const tap = (s) => edit((x) => { const v = x.run[s] ? next[x.run[s]] : 'up'; if (v) x.run[s] = v; else delete x.run[s]; });
  const end = async (how, seat, text) => { if (await ask(text)) { finishElection(how, seat, how === 'later' && !result.max ? null : record()); onClose(); } };
  return (
    <Modal title={pk ? '警長 PK 投票' : '警長競選'} icon={<Award size={20} className="warn" />} onClose={onClose}
      footer={<button type="button" className="btn primary" disabled={!chosen} onClick={() => end('elected', chosen, `${chosen} 號當選警長，並公布昨晚死訊？`)}>{chosen ? `${chosen} 號當選` : '尚未選出'}</button>}>
      <p className="muted small">結束競選後才會記錄昨晚的死訊。可以先關閉，稍後再回來。</p>
      {!pk && (
        <div className="stack">
          <span className="bold">1. 上警的玩家</span>
          <p className="muted small">點一下是上警，再點是退水，第三下清除。退水的人不能投票。</p>
          <SeatGrid seats={alive} selected={running} tone="yellow" onPick={tap} sub={(s) => ({ up: '上警', quit: '已退水' }[g.run[s]] || '')} />
          {running.length > 1 && <button type="button" className="btn sm" onClick={() => toWheel('up', onClose)}>用轉盤抽警上發言順序</button>}
        </div>
      )}
      <div className="stack">
        <span className="bold">{pk ? `PK 台：${list(pk)}` : '2. 警下投票'}</span>
        <VotePanel key={pk ? 'pk' : 'first'} result={result} voters={voters} ballots={ballots} extras={extras} emptyText="還沒有人上警" onChange={change('election')} />
      </div>
      {tied && !pk && <button type="button" className="btn warn" onClick={() => startPk('election', record(), result.winners)}>{list(result.winners)}平票：記錄並進入 PK</button>}
      {tied && pk && <p className="inset bold warn">再次平票，請依規則決定。</p>}
      <div className="row wrap">
        <button type="button" className="btn sm danger" onClick={() => end('none', null, '本局沒有警長（警徽流失），並公布昨晚死訊？')}>沒有警長</button>
        <button type="button" className="btn sm" onClick={() => end('later', null, '競選中斷（例如有狼人自爆），延到隔天再選，並公布昨晚死訊？')}>中斷，延到隔天</button>
      </div>
    </Modal>
  );
}

export function DayVoteModal({ onClose }) {
  const g = useStore('game');
  const { ballots = {}, extras: raw = {}, pk, call: picked = null } = g.vote;
  const alive = aliveOf(g);
  // PK 台上的人不投票。翻牌的白痴不能投票，也不會再被放逐
  const voters = alive.filter((s) => !g.revealed[s] && !pk?.includes(s));
  const targets = (pk || alive).filter((s) => alive.includes(s) && !g.revealed[s]);
  // 烏鴉的詛咒自動多算 1 票
  const crow = g.used.cursed && targets.includes(g.used.cursed) ? g.used.cursed : null;
  const extras = crow ? { ...raw, [crow]: (raw[crow] || 0) + 1 } : raw;
  // 警長歸票給一人算 1.5 票，否則 1 票。每一輪各選一次；0 是沒有歸票給一人，null 是還沒選
  const canCall = Boolean(g.sheriffSeat) && voters.includes(g.sheriffSeat);
  const call = canCall && (picked === 0 || targets.includes(picked)) ? picked : null;
  const sheriffVote = call ? 1.5 : 1;
  const result = tally(targets, voters, ballots, extras, g.sheriffSeat, sheriffVote);
  const voted = Object.keys(ballots).length > 0 || Object.values(raw).some(Boolean);
  const tied = voted && result.winners.length > 1;
  const single = voted && result.winners.length === 1 ? result.winners[0] : null;
  const record = () => toRecord('exile', Boolean(pk), result, g.sheriffSeat, false, canCall ? call || 0 : null);
  const idiot = single && canonRole(g.roles[single]) === '白痴';
  const sure = async () => !canCall || call !== null || !ballots[g.sheriffSeat] || ask('還沒選警長歸票，警長的票會算 1 票。確定記錄嗎？');
  const done = async (out) => { if (await sure()) { saveVote(record(), out); onClose(); } };
  return (
    <Modal title={pk ? '放逐 PK 投票' : '放逐投票'} icon={<Vote size={20} />} onClose={onClose}
      footer={tied && pk ? <button type="button" className="btn primary" onClick={() => done(null)}>再次平票，沒有人出局</button> : <>
        {idiot && <button type="button" className="btn primary" onClick={() => done({ reveal: single })}>{single} 號翻牌免疫</button>}
        <button type="button" className={`btn ${idiot ? 'danger' : 'solid-danger'}`} disabled={!single} onClick={() => done({ exile: single })}>{single ? `記錄並放逐 ${single} 號` : tied ? '平票' : '還沒有票'}</button>
      </>}>
      {pk && <p className="small">PK 台：{list(pk)}。台上的人不投票。</p>}
      {idiot && <p className="inset bold warn">{single} 號是白痴，可以翻牌免疫放逐。</p>}
      {crow && <p className="warn small bold">{crow} 號被烏鴉詛咒，已自動加 1 票。</p>}
      {canCall && (
        <label className="inset stack" style={{ gap: '.4rem' }}>
          <span className="row between bold"><span>{g.sheriffSeat} 號警長歸票</span><span className={call ? 'warn' : 'muted'}>算 {sheriffVote} 票</span></span>
          <select className="field" value={call === null ? '' : String(call)} onChange={(e) => change('vote')({ call: e.target.value === '' ? null : Number(e.target.value) })}>
            <option value="">還沒選（先算 1 票）</option>
            {targets.map((s) => <option key={s} value={s}>歸票 {s} 號</option>)}
            <option value="0">沒有歸票給一人</option>
          </select>
        </label>
      )}
      <VotePanel key={pk ? 'pk' : 'first'} result={result} voters={voters} ballots={ballots} extras={raw} sheriffSeat={g.sheriffSeat} sheriffVote={sheriffVote} onChange={change('vote')} />
      {tied && !pk && (
        <div className="alert">
          <span className="bold warn">{list(result.winners)}平票</span>
          <button type="button" className="btn primary" onClick={async () => { if (await sure()) startPk('vote', record(), result.winners); }}>記錄票型並進入 PK</button>
          <button type="button" className="btn sm" onClick={() => done(null)}>記錄票型，不 PK，沒有人出局</button>
        </div>
      )}
      {pk && <button type="button" className="btn sm" onClick={() => toWheel('tied', onClose)}>用轉盤抽 PK 發言順序</button>}
      {voted && <button type="button" className="btn sm plain" onClick={async () => { if (await ask('清空目前的票？')) change('vote')({ ballots: {}, extras: {} }); }}>清空票數</button>}
    </Modal>
  );
}
