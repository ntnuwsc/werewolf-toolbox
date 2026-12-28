import { useState } from 'react';
import VotePanel from './VotePanel';
import { tally } from '../lib/votes';
import { dayLabel, roundsOf, sameVotes, voteRounds } from '../lib/notes';
import { recording } from '../lib/game';

// 筆記的票型：上面記選到的那一天，下面自動整理整局誰投誰、誰跟誰同票
export default function NoteVotes({ g, data, day, seats, onVotes }) {
  const [kind, setKind] = useState('main');
  const [who, setWho] = useState(null);
  const [open, setOpen] = useState(false);
  const auto = recording(g);
  const n = day === 'up' ? 0 : Number(day.slice(1));
  // 在這一天投票之前就出局的人不列出來；已經有記到票的一律保留
  const ballots = data.votes?.[day]?.[kind] || {};
  const used = new Set([...Object.keys(ballots).map(Number), ...Object.values(ballots)]);
  const here = seats.filter((s) => { const o = g.out[s]; return !o || !n || o.day > n || (o.day === n && o.phase === 'day') || used.has(s); });
  const result = tally(here, here, ballots);
  const rounds = voteRounds(data, g);
  const save = (next) => onVotes({ ...data.votes, [day]: { ...data.votes?.[day], [kind]: next } });
  const same = who ? sameVotes(rounds, who, seats) : [];
  return (
    <section className="card stack">
      <h2>票型</h2>
      {auto ? <p className="muted small">復盤記錄進行中，這裡直接用那邊記的票。</p> : (
        <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
          <summary>記{dayLabel(day)}的票</summary>
          <div className="stack" style={{ marginTop: '.6rem' }}>
            <div className="row">{roundsOf(day).map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} className={`btn sm grow ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{l}</button>)}</div>
            <VotePanel key={day + kind} plain result={result} voters={here} ballots={ballots} extras={{}} onChange={(p) => save(p.ballots)} />
          </div>
        </details>
      )}
      {rounds.length > 0 ? (
        <>
          <span className="bold small">整局票型</span>
          <div className="table-x"><table className="votes">
            <thead><tr><th>號碼</th>{rounds.map((r, i) => <th key={i}>{r.label}</th>)}</tr></thead>
            <tbody>{seats.filter((s) => rounds.some((r) => r.ballots[s])).map((s) => (
              <tr key={s} className={who === s ? 'on' : ''}><th><button type="button" aria-pressed={who === s} aria-label={`看 ${s} 號和誰同票`} onClick={() => setWho(who === s ? null : s)}>{s}</button></th>
                {rounds.map((r, i) => <td key={i} className={who && r.ballots[who] && r.ballots[s] === r.ballots[who] ? 'hit' : ''}>{r.ballots[s] || '—'}</td>)}</tr>
            ))}</tbody>
          </table></div>
          {who ? <p className="small"><b>和 {who} 號同票：</b>{same.length ? same.map((x) => `${x.seat} 號 ${x.same}/${x.shared}`).join('、') : '沒有人'}<br /><span className="muted">例如 2/3 是兩人都有投的 3 輪裡，有 2 輪投給同一人。</span></p>
            : <p className="muted small">格子裡是投給幾號。點左邊的號碼，看他和誰同票。</p>}
        </>
      ) : <p className="muted small">記了票之後，這裡會整理出誰投誰、誰跟誰同票。</p>}
    </section>
  );
}
