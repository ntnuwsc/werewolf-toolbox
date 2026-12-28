// 放逐投票與警長競選共用的計票
export function tally(targets, voters, ballots = {}, extras = {}, sheriffSeat = null) {
  const rows = targets.map((seat) => {
    const list = voters.filter((v) => ballots[v] === seat);
    const extra = extras[seat] || 0;
    return { seat, voters: list, extra, score: list.reduce((s, v) => s + (v === sheriffSeat ? 1.5 : 1), 0) + extra };
  });
  const max = Math.max(0, ...rows.map((r) => r.score));
  return {
    rows,
    max,
    winners: max > 0 ? rows.filter((r) => r.score === max).map((r) => r.seat) : [],
    abstains: voters.filter((v) => !ballots[v])
  };
}
export const toRecord = (type, isPk, t, sheriffSeat, anonymous = false) => ({
  type,
  anonymous,
  isPk,
  records: t.rows.filter((r) => r.score > 0).sort((a, b) => b.score - a.score)
    .map((r) => ({ target: r.seat, totalScore: r.score, extra: r.extra, voters: r.voters.map((v) => ({ seat: v, isSheriff: v === sheriffSeat })) })),
  abstains: t.abstains
});
