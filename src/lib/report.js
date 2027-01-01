import { CAMP, campOf } from './handbook';
import { campAt, countExtra, extraText, seatsOf } from './game';
import { clock } from './format';

export const WINNER = { good: '好人陣營獲勝', wolves: '狼人陣營獲勝', third: '第三方陣營獲勝' };
const RULE = { edge: '屠邊', all_kill: '屠城' };

// 整局的時間線：事件和票型依發生順序排在一起
export function timeline(g, withNight = true) {
  const events = [
    ...g.log.filter((e) => withNight || e.phase !== 'night').map((e) => ({ n: e.n, group: e.phase === 'night' ? `第 ${e.day} 夜` : `第 ${e.day} 天`, text: e.text })),
    ...g.votes.map((v) => {
      const rows = v.records.map((r) => `${r.target} 號 ${r.totalScore} 票${r.voters.length ? `（${r.voters.map((x) => x.seat).join('、')}）` : ''}`);
      return { n: v.n, group: `第 ${v.day} 天`, text: `${v.name}：${v.call ? `警長歸票 ${v.call} 號；` : ''}${rows.join('；') || '沒有人得票'}${v.abstains.length ? `；未投票 ${v.abstains.join('、')}` : ''}` };
    })
  ].sort((a, b) => a.n - b.n);
  const groups = [];
  events.forEach((e) => { if (groups.at(-1)?.title !== e.group) groups.push({ title: e.group, items: [] }); groups.at(-1).items.push(e.text); });
  return groups;
}

// 每個人的放逐票：投了幾輪、其中幾輪投給狼人
export function voteStats(g) {
  const votes = {};
  g.votes.filter((v) => v.type === 'exile').forEach((v) => v.records.forEach((x) => x.voters.forEach(({ seat }) => {
    votes[seat] ||= { total: 0, wolf: 0 };
    votes[seat].total += 1;
    if (campAt(g, x.target) === 'wolf') votes[seat].wolf += 1;
  })));
  return votes;
}

export function buildReport(g, withNight = true) {
  const head = [
    `日期：${new Date(g.startedAt || Date.now()).toLocaleDateString('zh-TW')}`,
    `版型：${g.board || '自訂配置'}（${g.seats} 人・${RULE[g.winRule]}）`,
    ...(g.host ? [`法官：${g.host}`] : []),
    `結果：${WINNER[g.result.winner]}${g.result.reason ? `（${g.result.reason}）` : ''}`
  ];
  const roles = seatsOf(g).map((s) => {
    const camp = campAt(g, s);
    const o = g.out[s];
    const changed = camp && camp !== campOf(g.roles[s]) ? `（最後是${CAMP[camp].short}陣營）` : '';
    return `${s} 號${g.names[s] ? ` ${g.names[s]}` : ''}：${g.roles[s]}${changed}・${o ? `第 ${o.day} ${o.phase === 'night' ? '夜' : '天'}出局` : '存活'}${g.sheriffSeat === s ? '・警長' : ''}`;
  });
  const spoken = Object.entries(g.speech).filter(([, v]) => v > 0).map(([s, v]) => `${s} 號 ${clock(v)}`);
  const hits = Object.entries(voteStats(g)).filter(([s]) => campAt(g, s) !== 'wolf').map(([s, v]) => `${s} 號 ${v.wolf}/${v.total}`);
  return [
    { title: '狼人殺復盤記錄', items: head, main: true },
    { title: '身分', items: roles },
    ...timeline(g, withNight),
    ...(hits.length ? [{ title: '放逐票投給狼人的次數（投中／投票，不列狼人）', items: [hits.join('、')] }] : []),
    ...(g.extra?.length ? [{ title: '加時', items: [...new Set(g.extra.map((x) => x.day))].sort((a, b) => a - b).map((d) => `第 ${d} 天：${extraText(countExtra(g.extra.filter((x) => x.day === d)))}`) }] : []),
    ...(spoken.length ? [{ title: '發言總時間', items: [spoken.join('、')] }] : [])
  ];
}
export const reportText = (blocks) => blocks.map((b) => [b.main ? b.title : `【${b.title}】`, ...b.items].join('\n')).join('\n\n');

// 存進試算表的資料。格式和輔助程式相同，另外多了 report（整份復盤文字）
export function buildRecord(g) {
  const wins = { good: ['god', 'villager'], wolves: ['wolf'], third: ['third'] }[g.result.winner];
  const votes = voteStats(g);
  return {
    type: 'game', id: g.id, at: new Date(g.startedAt).toISOString(), board: g.board || '自訂配置', seats: g.seats,
    dual: false, winRule: g.winRule, days: g.day, winner: g.result.winner, reason: g.result.reason,
    label: '工具箱', host: g.host, minutes: Math.max(1, Math.round((g.result.at - g.startedAt) / 60000)),
    players: seatsOf(g).map((s) => {
      const camp = campAt(g, s);
      return { seat: s, name: g.names[s] || '', role: g.roles[s], camp, alive: !g.out[s], win: camp && camp !== 'variable' ? wins.includes(camp) : null, speech: g.speech[s] || 0, votes: votes[s]?.total || 0, votesOnWolf: votes[s]?.wolf || 0 };
    }),
    report: reportText(buildReport(g))
  };
}

// 畫成圖片，方便傳到群組
export function reportImage(blocks) {
  const W = 1080; const P = 64; const font = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  const c = document.createElement('canvas');
  const x = c.getContext('2d');
  const wrap = (text, size) => {
    x.font = `400 ${size}px ${font}`;
    const out = []; let line = '';
    for (const ch of text) { if (x.measureText(line + ch).width > W - P * 2 && !'、，。；：）'.includes(ch)) { out.push(line); line = ch; } else line += ch; }
    return [...out, line];
  };
  const rows = [];
  blocks.forEach((b) => {
    rows.push({ t: b.title, size: b.main ? 54 : 36, bold: true, h: b.main ? 92 : 88, color: b.main ? '#ffffff' : '#7fb0ff' });
    b.items.forEach((i) => wrap(i, 31).forEach((t, k) => rows.push({ t, size: 31, h: k ? 44 : 50, color: '#e7edf6' })));
  });
  c.width = W;
  c.height = Math.min(16000, rows.reduce((s, r) => s + r.h, P * 2));
  x.fillStyle = '#0f172a'; x.fillRect(0, 0, W, c.height);
  let y = P;
  rows.forEach((r) => { y += r.h; x.fillStyle = r.color; x.font = `${r.bold ? 700 : 400} ${r.size}px ${font}`; x.fillText(r.t, P, y - 14); });
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('無法產生圖片'))), 'image/png'));
}
