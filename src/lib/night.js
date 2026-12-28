// 夜間結算：只算規則單純、手冊寫明的角色，其他角色由法官在「結算」調整
// 交換：狼術師先、魔術師後（手冊「魔幻對決」）。回傳「選擇的號碼 → 實際作用的號碼」
export function swapMap(swaps = {}) {
  const one = (pair, x) => (pair?.length === 2 ? (x === pair[0] ? pair[1] : x === pair[1] ? pair[0] : x) : x);
  return (x) => (x ? one(swaps['魔術師'], one(swaps['狼術師'], x)) : null);
}

// 只選一個目標的角色。key 也是伺服器記憶「上一晚選誰」的名稱
// from：第幾晚開始；noRepeat：不能連續兩晚同一人；noSelf：不能選自己；once：整場一次；see：查驗類
export const SINGLE = {
  狼美人: { verb: '魅惑', tone: 'purple', noRepeat: true, noSelf: true },
  流光伯爵: { verb: '庇護', tone: 'green', from: 2, noRepeat: true, noSelf: true },
  獵魔人: { verb: '狩獵', tone: 'red', from: 2, noSelf: true },
  毒師: { verb: '毒', tone: 'purple', once: true },
  烏鴉: { verb: '詛咒', tone: 'yellow', noRepeat: true },
  禁言長老: { verb: '禁言', tone: 'yellow', noRepeat: true },
  純白之女: { verb: '查驗', tone: 'green', noSelf: true, see: 'role' },
  石像鬼: { verb: '查驗', tone: 'green', noSelf: true, see: 'role' },
  混血兒: { verb: '選為榜樣', tone: 'yellow', once: true, noSelf: true },
  機械狼: { verb: '學習', tone: 'yellow', once: true, noSelf: true }
};

/* 回傳 { causes, dreamed, notes, twice }
   causes：{ 座位: wolf｜poison｜dream｜hunt｜verdict｜charm }
   twice：同一晚中了兩次傷害的座位（雙能並存時會連扣兩條命） */
export function resolveNight(night, ctx = {}) {
  const { dreamers = [], lastDreamed = null, poisonProof = [], hunts = [], shield = null, toxin = null, verdict = null, beauties = [], charmed = null, isWolf = () => false } = ctx;
  const to = swapMap(night.swaps);
  const kill = to(night.kill);
  const guard = to(night.guard);
  const poison = to(night.poison);
  const dreamed = to(night.dream);
  const hits = {};
  const notes = [];
  const hit = (seat, cause) => { (hits[seat] ||= []).push(cause); };

  if (kill) {
    const guarded = guard === kill;
    if (guarded === Boolean(night.saved)) hit(kill, 'wolf'); // 都沒有 → 出局；同守同救 → 出局
    if (guarded && night.saved) notes.push(`同守同救：${kill} 號仍會出局。`);
  }
  [poison, toxin].filter(Boolean).forEach((s) => {
    if (poisonProof.includes(s)) notes.push(`${s} 號是獵魔人，免疫毒藥。`);
    else hit(s, 'poison');
  });
  hunts.forEach(({ hunter, target }) => {
    if (isWolf(target)) hit(target, 'hunt');
    else { hit(hunter, 'hunt'); notes.push(`獵魔人狩獵失敗：${target} 號不是狼人，${hunter} 號獵魔人出局。`); }
  });
  if (verdict) { hit(verdict, 'verdict'); notes.push(`純白之女查驗到狼人：${verdict} 號出局。`); }

  // 流光庇護、夢遊者：免疫所有夜間傷害
  if (shield && hits[shield]) { delete hits[shield]; notes.push(`${shield} 號受到流光庇護，免疫今晚的傷害。`); }
  if (dreamed && hits[dreamed]) { delete hits[dreamed]; notes.push(`${dreamed} 號是夢遊者，免疫今晚的傷害。`); }

  // 夢遊出局和殉情會互相牽動，算到沒有變化為止
  const dream = (why) => {
    if (dreamed === shield) { notes.push(`${dreamed} 號受到流光庇護，今晚不會被夢遊出局。`); return; }
    hit(dreamed, 'dream');
    notes.push(why);
  };
  let dreamDone = !dreamed;
  if (!dreamDone && dreamed === lastDreamed) { dream(`${dreamed} 號連續兩晚被攝夢，被夢遊出局。`); dreamDone = true; }
  let charmDone = !charmed;
  for (let i = 0; i < 3; i++) {
    const beauty = !charmDone && beauties.find((s) => hits[s]);
    if (beauty) {
      charmDone = true;
      if (hits[charmed]) { /* 已經出局 */ } else if (charmed === shield || charmed === dreamed) notes.push(`狼美人 ${beauty} 號出局，但被魅惑的 ${charmed} 號免疫今晚的傷害，這裡先不算殉情。`);
      else { hit(charmed, 'charm'); notes.push(`狼美人 ${beauty} 號出局，被魅惑的 ${charmed} 號殉情。`); }
    }
    const fallen = !dreamDone && dreamers.find((s) => hits[s]);
    if (fallen) { dreamDone = true; dream(`攝夢人 ${fallen} 號出局，${dreamed} 號被夢遊出局。`); }
  }

  const causes = {};
  // 同時中刀和毒時算被毒，不能開槍
  Object.entries(hits).forEach(([s, list]) => { causes[s] = list.includes('poison') ? 'poison' : list.at(-1); });
  return { causes, dreamed, notes, twice: Object.keys(hits).filter((s) => hits[s].length > 1).map(Number) };
}

// 熊：天亮後，和熊相鄰的兩名存活玩家中有沒有狼人
export function bearRoars(bear, seats, isAlive, isWolf) {
  const at = seats.indexOf(bear);
  const next = (d) => { for (let i = 1; i < seats.length; i++) { const s = seats[(at + d * i + seats.length * i) % seats.length]; if (isAlive(s)) return s; } return null; };
  return [next(1), next(-1)].some((s) => s && s !== bear && isWolf(s));
}
