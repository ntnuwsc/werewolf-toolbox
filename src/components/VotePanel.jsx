import { useState } from 'react';
import { Crown } from 'lucide-react';

// 計票盤：先點被投的人，再點有舉手的人。放逐投票、警長競選和 PK 都用這一個
// plain：只記誰投誰，不能額外加票（私人筆記用）
export default function VotePanel({ plain = false, result, voters, ballots, extras, sheriffSeat, sheriffVote = 1.5, onChange, emptyText = '沒有可以投的對象' }) {
  const [picked, setPicked] = useState(null);
  const active = result.rows.some((r) => r.seat === picked) ? picked : null;
  const vote = (voter) => {
    const next = { ...ballots };
    if (next[voter] === active) delete next[voter]; else next[voter] = active;
    onChange({ ballots: next });
  };
  const bump = (seat, d) => onChange({ extras: { ...extras, [seat]: Math.max(0, (extras[seat] || 0) + d) } });
  if (!result.rows.length) return <p className="muted small">{emptyText}</p>;
  return (
    <>
      <div className="grid3">
        {result.rows.map((r) => {
          const top = result.winners.includes(r.seat);
          return (
            <button key={r.seat} type="button" aria-pressed={active === r.seat} className={`tile ${active === r.seat ? 'on' : top ? 'on yellow' : ''}`} onClick={() => setPicked(active === r.seat ? null : r.seat)}>
              <span className="row" style={{ gap: '.25rem' }}>{r.seat} 號{r.seat === sheriffSeat && <Crown size={13} className="warn" />}</span>
              <span className={r.score ? 'danger' : 'muted'}>{r.score} 票</span>
              <span className="sub ellipsis">{r.voters.length ? r.voters.join('、') : '—'}{r.extra > 0 && `（+${r.extra}）`}</span>
            </button>
          );
        })}
      </div>
      {active ? (
        <div className="inset stack">
          <div className="row between wrap">
            <span className="bold">投 {active} 號的人：</span>
            {!plain && <span className="row"><button type="button" className="btn sm" onClick={() => bump(active, 1)}>加 1 票</button>{(extras[active] || 0) > 0 && <button type="button" className="btn sm" onClick={() => bump(active, -1)}>減 1 票</button>}</span>}
          </div>
          <div className="row wrap" style={{ gap: '.4rem' }}>
            {voters.map((v) => (
              <button key={v} type="button" aria-pressed={ballots[v] === active} className={`chip ${ballots[v] === active ? 'on' : ''}`} style={{ opacity: ballots[v] && ballots[v] !== active ? 0.55 : 1 }} onClick={() => vote(v)}>
                {v} 號{v === sheriffSeat && `（警長 ${sheriffVote}）`}{ballots[v] && ballots[v] !== active && `→${ballots[v]}`}
              </button>
            ))}
          </div>
        </div>
      ) : <p className="muted small">先點一位被投的玩家，再點投給他的人。</p>}
      <p className="muted small">未投票：{result.abstains.length ? result.abstains.map((s) => `${s} 號`).join('、') : '無'}</p>
    </>
  );
}
