// 放逐投票與警長競選共用的計票
// sheriffVote：社內規則是警長歸票給一人時 1.5 票，否則 1 票
export function tally(targets, voters, ballots = {}, extras = {}, sheriffSeat = null, sheriffVote = 1.5) {
  const rows = targets.map((seat) => {
    const list = voters.filter((v) => ballots[v] === seat);
    const extra = extras[seat] || 0;
    return { seat, voters: list, extra, score: list.reduce((s, v) => s + (v === sheriffSeat ? sheriffVote : 1), 0) + extra };
  });
  const max = Math.max(0, ...rows.map((r) => r.score));
  return {
    rows,
    max,
    winners: max > 0 ? rows.filter((r) => r.score === max).map((r) => r.seat) : [],
    abstains: voters.filter((v) => !ballots[v])
  };
}
export const toRecord = (type, isPk, t, sheriffSeat, anonymous = false, call = null) => ({
  type,
  call, // 警長歸票：座位；0 是沒有歸票給一人；null 是沒有警長或沒有選
  anonymous,
  isPk,
  records: t.rows.filter((r) => r.score > 0).sort((a, b) => b.score - a.score)
    .map((r) => ({ target: r.seat, totalScore: r.score, extra: r.extra, voters: r.voters.map((v) => ({ seat: v, isSheriff: v === sheriffSeat })) })),
  abstains: t.abstains
});
