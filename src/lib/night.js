// 夜間結算：只算規則單純、手冊寫明的角色，其他角色由法官在「結算」調整
// 交換：狼術師先、魔術師後（手冊「魔幻對決」）。回傳「選擇的號碼 → 實際作用的號碼」
export function swapMap(swaps = {}) {
  const one = (pair, x) => (pair?.length === 2 ? (x === pair[0] ? pair[1] : x === pair[1] ? pair[0] : x) : x);
  return (x) => (x ? one(swaps['魔術師'], one(swaps['狼術師'], x)) : null);
}

// 只選一個目標的角色。key 也是伺服器記憶「上一晚選誰」的名稱
// from：第幾晚開始；noRepeat：不能連續兩晚同一人；never：同一人整場只能選一次；rest：不能連續兩晚使用
// noSelf：不能選自己；foe：不能選狼人；once：整場一次；see：查驗類；voted：只能選白天放逐時投過的人
export const SINGLE = {
  狼美人: { verb: '魅惑', tone: 'purple', noRepeat: true, noSelf: true },
  流光伯爵: { verb: '庇護', tone: 'green', from: 2, noRepeat: true, noSelf: true },
  獵魔人: { verb: '狩獵', tone: 'red', from: 2, noSelf: true },
  毒師: { verb: '毒', tone: 'purple', once: true },
  烏鴉: { verb: '詛咒', tone: 'yellow', noRepeat: true },
  禁言長老: { verb: '禁言', tone: 'yellow', noRepeat: true },
  純白之女: { verb: '查驗', tone: 'green', noSelf: true, see: 'role' },
  石像鬼: { verb: '查驗', tone: 'green', noSelf: true, see: 'role' },
  狼巫: { verb: '查驗', tone: 'green', foe: true, see: 'role' },
  混血兒: { verb: '選為榜樣', tone: 'yellow', once: true, noSelf: true },
  覺醒孤獨少女: { verb: '追崇', tone: 'yellow', once: true, noSelf: true },
  機械狼: { verb: '學習', tone: 'yellow', once: true, noSelf: true },
  夢魘: { verb: '恐懼', tone: 'purple', noRepeat: true },
  蝕日侍女: { verb: '吞噬', tone: 'purple', from: 2, noRepeat: true, foe: true },
  黑蝙蝠: { verb: '庇護', tone: 'green', never: true },
  小紅帽: { verb: '標記', tone: 'yellow', rest: true, noSelf: true },
  潛行者: { verb: '暗殺', tone: 'red', once: true, voted: true }
};

// 機械狼學到這些角色後，下一晚開始可以做的事。其他角色由法官在「結算」調整
export const MECH = {
  通靈師: { verb: '查驗', tone: 'green', see: 'role' },
  預言家: { verb: '查驗', tone: 'green', see: 'camp' },
  純白之女: { verb: '查驗', tone: 'green', see: 'role' },
  守衛: { verb: '守護', tone: 'green', once: true, noRepeat: true },
  女巫: { verb: '毒', tone: 'purple', once: true },
  狼人: { verb: '額外擊殺', tone: 'red', once: true, blade: true }
};

// 九尾妖狐剩下的尾巴：平民出局少 1 條，神職出局少 2 條。camps：已出局玩家的陣營（不含九尾妖狐自己）
export const tailsLeft = (camps) => Math.max(0, 9 - camps.reduce((n, c) => n + ({ villager: 1, god: 2 }[c] || 0), 0));

/* 回傳 { causes, dreamed, notes, twice, bounced, bindDone, guardUsed }
   causes：{ 座位: wolf｜poison｜dream｜hunt｜verdict｜charm｜follow｜other }
   strikes：其他技能直接造成的出局 [{ seat, note }]
   foxes：咒狐，狼刀無效；shelter：黑蝙蝠庇護的人，反彈給 guards／witches；hood＋mark：小紅帽和被標記的人
   bound：尋香魅影綁定的兩人；mech：機械狼學到的 { poison, guard, extra }；wolfProof：狼外婆遺志，狼人今晚免疫傷害
   bounced、bindDone、guardUsed：黑蝙蝠、尋香魅影、機械狼的守護今晚已經生效，之後失去技能
   twice：同一晚中了兩次傷害的座位（雙能並存時會連扣兩條命） */
export function resolveNight(night, ctx = {}) {
  const { dreamers = [], lastDreamed = null, poisonProof = [], hunts = [], shield = null, toxin = null, verdict = null, beauties = [], charmed = null, isWolf = () => false,
    strikes = [], foxes = [], shelter = null, guards = [], witches = [], hood = null, mark = null, bound = null, mech = {}, wolfProof = false } = ctx;
  const to = swapMap(night.swaps);
  const kill = to(night.kill);
  let guard = to(night.guard);
  let poison = to(night.poison);
  const dreamed = to(night.dream);
  const hits = {};
  const notes = [];
  const hit = (seat, cause) => { (hits[seat] ||= []).push(cause); };

  // 黑蝙蝠：守護或毒到被庇護的人，技能失效並反彈給使用者；兩者同時發生時只反彈守護
  let bounced = false;
  if (shelter && guard === shelter && guards.length) { bounced = true; guard = null; hit(guards[0], 'bounce'); notes.push(`${shelter} 號受到黑蝙蝠庇護：守護失效，守衛 ${guards[0]} 號被反彈出局。`); }
  else if (shelter && poison === shelter && witches.length) { bounced = true; poison = null; hit(witches[0], 'bounce'); notes.push(`${shelter} 號受到黑蝙蝠庇護：毒藥失效，女巫 ${witches[0]} 號被反彈出局。`); }

  if (kill && foxes.includes(kill)) notes.push(`${kill} 號是咒狐，被狼人擊殺不會出局。`);
  else if (kill) {
    const guarded = guard === kill;
    if (guarded === Boolean(night.saved)) hit(kill, 'wolf'); // 都沒有 → 出局；同守同救 → 出局
    if (guarded && night.saved) notes.push(`同守同救：${kill} 號仍會出局。`);
  }
  // 小紅帽被狼人擊殺：由被標記的玩家代替出局
  if (hood && mark && hits[hood]?.includes('wolf')) { delete hits[hood]; hit(mark, 'hood'); notes.push(`小紅帽 ${hood} 號被狼人擊殺，由被標記的 ${mark} 號代替出局。`); }
  const extra = to(mech.extra);
  if (extra && extra !== kill) { if (foxes.includes(extra)) notes.push(`${extra} 號是咒狐，被狼人擊殺不會出局。`); else hit(extra, 'wolf'); }
  [poison, toxin, to(mech.poison)].filter(Boolean).forEach((s) => {
    if (poisonProof.includes(s)) notes.push(`${s} 號是獵魔人，免疫毒藥。`);
    else hit(s, 'poison');
  });
  hunts.forEach(({ hunter, target }) => {
    if (isWolf(target)) hit(target, 'hunt');
    else { hit(hunter, 'hunt'); notes.push(`獵魔人狩獵失敗：${target} 號不是狼人，${hunter} 號獵魔人出局。`); }
  });
  if (verdict) { hit(verdict, 'verdict'); notes.push(`純白之女查驗到狼人：${verdict} 號出局。`); }

  strikes.forEach(({ seat, note, cause = 'other' }) => { hit(seat, cause); notes.push(note); });

  // 機械狼的守護、流光庇護、夢遊者、狼外婆的遺志：免疫夜間傷害
  const shell = to(mech.guard);
  const guardUsed = Boolean(shell && hits[shell]);
  if (guardUsed) { delete hits[shell]; notes.push(`${shell} 號受到機械狼守護，不會因夜晚技能出局。`); }
  if (shield && hits[shield]) { delete hits[shield]; notes.push(`${shield} 號受到流光庇護，免疫今晚的傷害。`); }
  if (dreamed && hits[dreamed]) { delete hits[dreamed]; notes.push(`${dreamed} 號是夢遊者，免疫今晚的傷害。`); }

  if (wolfProof) Object.keys(hits).map(Number).filter(isWolf).forEach((s) => { delete hits[s]; notes.push(`狼外婆的遺志生效：${s} 號是狼人，免疫今晚的傷害。`); });
  // 機械狼的額外擊殺和狼刀是同一人：無視所有保護
  if (extra && extra === kill) { hit(kill, 'wolf'); notes.push(`機械狼的額外擊殺和狼刀都是 ${kill} 號，無視任何保護，必定出局。`); }

  // 夢遊出局和殉情會互相牽動，算到沒有變化為止
  const dream = (why) => {
    if (dreamed === shield) { notes.push(`${dreamed} 號受到流光庇護，今晚不會被夢遊出局。`); return; }
    hit(dreamed, 'dream');
    notes.push(why);
  };
  let dreamDone = !dreamed;
  if (!dreamDone && dreamed === lastDreamed) { dream(`${dreamed} 號連續兩晚被攝夢，被夢遊出局。`); dreamDone = true; }
  let charmDone = !charmed;
  let bindDone = false;
  for (let i = 0; i < 4; i++) {
    const [x, y] = bound || [];
    if (bound && !bindDone && (hits[x] || hits[y])) {
      bindDone = true;
      const [first, other] = hits[x] ? [x, y] : [y, x];
      if (hits[other]) { /* 兩人都已經出局 */ } else if ([shield, dreamed].includes(other)) notes.push(`${first} 號出局，但被綁定的 ${other} 號免疫今晚的傷害，不會跟隨出局。`);
      else { hit(other, 'follow'); notes.push(`${first} 號出局，被尋香魅影綁定的 ${other} 號跟隨出局。`); }
    }
    const beauty = !charmDone && beauties.find((s) => hits[s]);
    if (beauty) {
      charmDone = true;
      if (hits[charmed]) { /* 已經出局 */ } else if (charmed === shield || charmed === dreamed) notes.push(`狼美人 ${beauty} 號出局，但被魅惑的 ${charmed} 號免疫今晚的傷害，不會殉情。`);
      else { hit(charmed, 'charm'); notes.push(`狼美人 ${beauty} 號出局，被魅惑的 ${charmed} 號殉情。`); }
    }
    const fallen = !dreamDone && dreamers.find((s) => hits[s]);
    if (fallen) { dreamDone = true; dream(`攝夢人 ${fallen} 號出局，${dreamed} 號被夢遊出局。`); }
  }

  const causes = {};
  // 同時中刀和毒時算被毒，不能開槍
  Object.entries(hits).forEach(([s, list]) => { causes[s] = list.includes('poison') ? 'poison' : list.at(-1); });
  return { causes, dreamed, notes, twice: Object.keys(hits).filter((s) => hits[s].length > 1).map(Number), bounced, bindDone, guardUsed };
}

// 熊：天亮後，和熊相鄰的兩名存活玩家中有沒有狼人
export function bearRoars(bear, seats, isAlive, isWolf) {
  const at = seats.indexOf(bear);
  const next = (d) => { for (let i = 1; i < seats.length; i++) { const s = seats[(at + d * i + seats.length * i) % seats.length]; if (isAlive(s)) return s; } return null; };
  return [next(1), next(-1)].some((s) => s && s !== bear && isWolf(s));
}
