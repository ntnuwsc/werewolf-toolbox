import { useEffect, useRef, useState } from 'react';
import { MoonStar } from 'lucide-react';
import { Modal, SeatGrid, RoleText } from './ui';
import { MECH, SINGLE, bearRoars, resolveNight, swapMap, tailsLeft } from '../lib/night';
import { scriptOf } from '../lib/script';
import { CAMP, campOf, canonRole, interactions, meetsWolves, nightSteps, roleInfo, seerResult, useHandbook } from '../lib/handbook';

// 補充說明有些底下還有細項（例如機械狼），攤成一條一條的文字
const notesOf = (role) => (roleInfo(role)?.notes || []).flatMap((n) => (typeof n === 'string' ? [n] : [n.t, ...(n.sub || [])]));

// 實體牌：第一晚叫醒角色時，直接點他是幾號，不用事先填好身分
function AssignRow({ options, seats, onAssign, open }) {
  const [role, setRole] = useState(options[0][0]);
  const now = options.find(([r]) => r === role) || options[0];
  return (
    <details className="inset" open={open}>
      <summary>填身分：誰是{options.length === 1 ? now[0] : '…'}？（還差 {options.reduce((s, [, n]) => s + n, 0)} 人）</summary>
      <div className="stack" style={{ marginTop: '.5rem' }}>
        {options.length > 1 && <div className="row wrap" style={{ gap: '.35rem' }}>{options.map(([r, n]) => <button key={r} type="button" aria-pressed={now[0] === r} className={`chip ${now[0] === r ? 'on' : ''}`} onClick={() => setRole(r)}>{r} ×{n}</button>)}</div>}
        <div className="row wrap" style={{ gap: '.4rem' }}>{seats.map((s) => <button key={s} type="button" className="chip seat-chip" aria-label={`${s} 號是${now[0]}`} onClick={() => onAssign(s, now[0])}>{s}</button>)}</div>
      </div>
    </details>
  );
}

// 夜間流程：順序照社團手冊的版型。死訊的算法在 lib/night.js，沒列在那裡的角色只記錄目標
export default function NightWizardModal({ state, night, onChange, onClose, onFinish, onRole, onAssign, cardsLeft = {} }) {
  const { draftRoles, playerStatus, playerDualRoles, used, totalSeats, seatCamps, roleCamps } = state;
  const seats = Array.from({ length: totalSeats }, (_, i) => i + 1);
  const alive = (s) => playerStatus[s]?.isAlive;
  // 發牌可能用別名（例如天眼＝通靈師），比對一律用正式名稱。雙能並存時，手上剩下的牌都有效
  const both = state.isDualRole && state.dualMode === 'both';
  const cards = (s) => { const d = playerDualRoles[s]; return both && d && alive(s) ? d.roles.slice(d.activeIndex) : [draftRoles[s]]; };
  const roleOf = (s) => cards(s).filter(Boolean).join('＋');
  const canon = (s) => cards(s).map(canonRole);
  const losing = (role) => seats.filter((s) => alive(s) && canonRole(draftRoles[s]) === role); // 今晚中傷害會先失去這張牌的人
  const campNow = (s) => seatCamps[s] || (cards(s).some((x) => campOf(x, roleCamps) === 'wolf') ? 'wolf' : campOf(draftRoles[s], roleCamps));
  const isWolf = (s) => campNow(s) === 'wolf';
  const board = useHandbook().boards.find((b) => b.name === state.boardName);
  const notices = (board?.notices || []).filter((n) => !n.includes('首夜') || state.dayNumber === 1);
  // 照整個版型念：沒發出的底牌、雙身分還沒生效的牌也要念，玩家才聽不出差別
  const steps = nightSteps(state.boardName, state.boardConfig, state.dayNumber === 1);
  const at = Math.min(night.step || 0, steps.length);
  const step = steps[at];
  // 目前的步驟自動捲到看得見的位置
  const strip = useRef(null);
  useEffect(() => { strip.current?.children[at]?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [at]);
  const set = (patch) => onChange({ ...night, ...patch });
  const go = (i) => set({ step: Math.max(0, Math.min(steps.length, i)) });

  const holders = (roles) => seats.filter((s) => canon(s).some((x) => roles.includes(x)));
  // 「獵魔人1」「獵魔人2」依座位順序各對應一人
  const huntersOf = (st) => { const list = holders(['獵魔人']); const n = /(\d)$/.exec(st.name); return n ? list.slice(n[1] - 1, n[1]) : list; };
  const unfilled = seats.filter((s) => !draftRoles[s]); // 還沒填身分的座位
  const has = (role) => holders([role]).length > 0 || state.boardConfig.some((x) => canonRole(x) === role);
  const assignable = (st) => Object.entries(cardsLeft).filter(([r, n]) => n > 0 && (st.name === '狼人' ? campOf(r) === 'wolf' && meetsWolves(r) : st.roles.includes(canonRole(r))));
  const atRest = (l) => !l.some(alive) && !(l.length === 0 && unfilled.length > 0);
  const shown = (s) => roleOf(s) || '還沒填身分';
  const activeHolder = (role) => holders([role]).some(alive);

  // 自動計算死訊
  const swaps = night.swaps || {};
  const actual = swapMap(swaps);
  const dreamers = losing('攝夢人');
  // 單一目標的角色：night.acts[步驟名稱] = 座位
  const acts = night.acts || {};
  const singleOf = (st) => st.roles.find((x) => SINGLE[x]);
  const chosenBy = (role) => { const st = steps.find((x) => x.roles.includes(role) && acts[x.name]); return st ? actual(acts[st.name]) : null; };
  // 夢魘：被恐懼的人今晚沒有技能；狼人被恐懼，今晚不能擊殺
  const fear = chosenBy('夢魘');
  const mute = (role) => { const h = holders([role]).filter(alive); return Boolean(fear) && role !== '夢魘' && h.length > 0 && h.every((s) => s === fear); };
  const wolfFear = Boolean(fear) && isWolf(fear);
  const target = (role) => (mute(role) ? null : chosenBy(role));
  const kill = wolfFear ? null : night.kill;
  const guard = mute('守衛') ? null : night.guard;
  const poison = mute('女巫') ? null : night.poison;
  const dream = mute('攝夢人') ? null : night.dream;
  // 蝕日侍女：吞噬後在自己的步驟就用掉技能（社長確認，2026-12-29），原本的人今晚沒有技能
  const maid = holders(['蝕日侍女']).find(alive);
  const eaten = target('蝕日侍女');
  const eats = (role) => Boolean(maid) && Boolean(eaten) && canon(eaten).includes(role);
  const users = (role) => holders([role]).filter(alive).map((s) => (s === eaten && maid ? maid : s)); // 今晚實際使用這個技能的人
  const saved = !mute('女巫') && Boolean(kill) && night.saved && !(eats('女巫') && kill === maid); // 吞噬來的解藥不能自救
  const hunts = steps.filter((st) => st.roles.includes('獵魔人') && acts[st.name]).map((st) => ({ hunter: huntersOf(st).find(alive), target: actual(acts[st.name]) })).filter((x) => x.hunter && x.hunter !== fear).map((x) => (x.hunter === eaten && maid ? { ...x, hunter: maid } : x));
  // 機械狼學到的技能，下一晚開始自動處理 MECH 列出的那幾種
  const learnt = used.learned?.['機械狼'];
  const mechSeat = holders(['機械狼']).find(alive);
  const mechRule = mechSeat ? MECH[learnt] : null;
  const packLeft = seats.filter((s) => alive(s) && isWolf(s) && s !== mechSeat);
  const mechUsed = Boolean(mechRule?.once && used.once?.[`機械狼${learnt}`]);
  const mechOn = Boolean(mechRule) && !mechUsed && mechSeat !== fear && (!mechRule.blade || packLeft.length === 0);
  const mechPick = mechOn ? night.mech || null : null;
  // 尋香魅影綁定的兩人
  const bindOn = holders(['尋香魅影']).some(alive) && !mute('尋香魅影') && !used.once?.['尋香魅影'];
  const bind = night.bind || [];
  // 狼外婆：隱身後查驗顯示好人；出局後的下一晚，預言家結果顛倒、狼人免疫夜間傷害
  const outs = used.outs || {};
  const granny = seats.find((s) => canonRole(draftRoles[s]) === '狼外婆');
  const stealth = Boolean(granny) && seats.some((s) => s !== granny && !alive(s) && isWolf(s) && outs[s] && outs[s].cause !== 'explode');
  const legacy = Boolean(granny) && !alive(granny) && outs[granny]?.day === state.dayNumber - 1;
  // 機械狼（社長確認，2026-12-29）：查驗結果照學到的身分。還沒學習，或學到會驗出狼人的狼，才是狼人；其他都是好人。今晚剛學的也算
  const MECHS = ['大機械狼', '小機械狼'];
  const learntNow = used.learned?.['機械狼'] || (target('機械狼') && draftRoles[target('機械狼')] ? canonRole(draftRoles[target('機械狼')]) : null);
  const isMech = (s) => canon(s).includes('機械狼');
  const mechLost = !learntNow && Boolean(used.once?.['機械狼'] || target('機械狼')); // 學習過，但被學的人還沒填身分
  const seenRole = (s) => cards(s).map((x) => (canonRole(x) === '機械狼' && learntNow ? learntNow : x)).filter(Boolean).join('＋');
  const mechNote = (s) => (isMech(s) ? learntNow ? `機械狼已學習「${learntNow}」，結果照學到的身分。` : mechLost ? '被學習的人還沒填身分，無法判斷。' : '機械狼還沒學習。'
    : canon(s).some((x) => MECHS.includes(x)) ? '這裡不會記錄他學到誰。已經學習的話，請照學到的身分告知。' : null);
  const looksWolf = (t) => cards(t).some((x) => {
    if (canonRole(x) === '機械狼' && learntNow) return seerResult(learntNow, campOf(learntNow, roleCamps)) === 'wolf';
    return seerResult(x, seatCamps[t] || campOf(x, roleCamps)) === 'wolf' && !(stealth && canonRole(x) === '狼外婆');
  });
  const unsure = (s) => !roleOf(s) || (isMech(s) && mechLost);
  // 其他技能直接造成的出局
  const foxes = holders(['咒狐']).filter(alive);
  const strikes = [];
  const hunted = state.dayNumber >= 2 ? target('狼巫') : null;
  if (hunted && canon(hunted).includes('純白之女')) strikes.push({ seat: hunted, note: `狼巫查驗到純白之女：${hunted} 號出局。` });
  const seen = [!mute('預言家') && actual(night.check), ...(!mute('覺醒預言家') && night.pair?.length === 2 ? night.pair.map(actual) : []), mechRule?.see === 'camp' && actual(mechPick)];
  if (learnt === '咒狐' && mechSeat && seen.includes(mechSeat)) strikes.push({ seat: mechSeat, note: `機械狼學到咒狐，${mechSeat} 號被預言家查驗，出局。` });
  foxes.filter((s) => seen.includes(s)).forEach((s) => strikes.push({ seat: s, note: `咒狐 ${s} 號被預言家查驗，出局。` }));
  if (target('潛行者')) strikes.push({ seat: target('潛行者'), cause: 'stalk', note: `潛行者暗殺 ${target('潛行者')} 號。` });
  if (maid && eaten && eaten === target('流光伯爵') && maid !== actual(dream)) strikes.push({ seat: maid, note: `蝕日侍女吞噬了受流光庇護的 ${eaten} 號，${maid} 號被反噬出局。` });
  const white = state.dayNumber >= 2 ? target('純白之女') : null;
  const { causes, dreamed, notes, twice, bounced, bindDone, guardUsed } = resolveNight({ ...night, kill, guard, saved, poison, dream }, {
    dreamers: eats('攝夢人') ? [maid] : dreamers, lastDreamed: used.lastDreamed, isWolf, hunts,
    poisonProof: users('獵魔人'),
    shield: target('流光伯爵'), toxin: target('毒師'), verdict: white && isWolf(white) ? white : null,
    beauties: losing('狼美人'), charmed: target('狼美人'),
    strikes, foxes, shelter: used.once?.['黑蝙蝠'] ? null : target('黑蝙蝠'), guards: users('守衛'), witches: users('女巫'),
    hood: losing('小紅帽')[0] || null, mark: target('小紅帽'), bound: bindOn && bind.length === 2 ? bind.map(actual) : null, wolfProof: legacy,
    mech: mechPick ? { [{ 守衛: 'guard', 女巫: 'poison', 狼人: 'extra' }[learnt] || 'none']: mechPick } : {}
  });
  const manual = night.manual || {};
  const falls = (s) => alive(s) && (manual[s] ?? Boolean(causes[s]));
  // 九尾妖狐：今晚出局的人也算，尾巴用完就出局
  const nine = holders(['九尾妖狐']).find(alive);
  const tails = nine ? tailsLeft(seats.filter((s) => s !== nine && draftRoles[s] && (!alive(s) || falls(s))).map((s) => seatCamps[s] || campOf(draftRoles[s], roleCamps))) : null;
  if (tails === 0 && !causes[nine]) { causes[nine] = 'other'; notes.push(`九尾妖狐 ${nine} 號失去所有尾巴，出局。`); }
  const casualties = seats.filter(falls);
  const moved = (s) => (s && actual(s) !== s ? `（交換後實際作用在 ${actual(s)} 號）` : '');

  const deadWhy = (s) => (alive(s) ? '' : '已出局');
  const notice = (...words) => notices.filter((n) => words.some((x) => n.includes(x))).map((n) => <p key={n} className="warn small bold">版型注意事項：{n}</p>);
  const toggle = (key, s) => set({ [key]: night[key] === s ? null : s });

  const who = (list) => (list.length
    ? list.map((s) => `${s} 號${roleOf(s) ? `（${roleOf(s)}${alive(s) ? '' : '・已出局'}）` : ''}`).join('、')
    : unfilled.length > 0 ? '還沒填這個角色是幾號'
    : step && step.roles.every((x) => !roleInfo(x) || !state.boardConfig.some((y) => canonRole(y) === x)) ? '這不是發出的牌，是遊戲中才產生的身分。請依前面的結果叫對應的玩家，沒有人就照念流程'
    : (state.isDualRole ? '目前沒有人生效這個身分，仍請照念流程' : '目前沒有人是這個角色，仍請照念流程'));
  const Info = ({ label, tone = '', color, children }) => <div className="inset center-text stack"><span className="muted small">{label}</span><span className={`bold ${tone}`} style={{ fontSize: '1.5rem', color }}>{children}</span></div>;
  const teammates = (me) => seats.filter((s) => alive(s) && isWolf(s) && !me.includes(s));
  const left = Object.entries(cardsLeft); // 沒選版型時是空的，不知道還差幾隻狼
  const packShort = !unfilled.length ? '' : !left.length ? '還有人沒填身分，隊友可能不完整。' : left.some(([x, n]) => n > 0 && campOf(x, roleCamps) === 'wolf') ? '還有狼人沒填身分，先在「狼人」那一步或「身分」填好，這裡才會顯示完整的隊友。' : '';
  // 今晚到目前為止，這個人能不能開槍
  const gunNow = (s) => (s === fear ? '被恐懼，不能開槍' : causes[s] === 'poison' ? '被毒，不能開槍' : causes[s] === 'dream' && canon(s).includes('獵人') ? '被夢遊出局，不能開槍' : causes[s] === 'follow' ? '跟隨出局，不能開槍' : causes[s] === 'bounce' && canon(s).includes('獵人') ? '被黑蝙蝠反彈出局，不能開槍' : '可以開槍');

  // 吞噬對象換人時，清掉那個技能已經選的目標
  const FIELDS = { 守衛: ['guard'], 女巫: ['poison', 'saved', 'selfSave'], 預言家: ['check'], 通靈師: ['psychic'], 覺醒預言家: ['pair'], 攝夢人: ['dream'] };
  const devour = (key, s) => {
    const next = { ...night, acts: { ...acts, [key]: acts[key] === s ? null : s } };
    [acts[key], s].filter(Boolean).flatMap((x) => canon(actual(x))).forEach((role) => {
      (FIELDS[role] || []).forEach((f) => { next[f] = null; });
      steps.filter((st) => st.name !== key && st.roles.includes(role)).forEach((st) => { next.acts[st.name] = null; if (next.picks) next.picks = { ...next.picks, [st.name]: [] }; });
    });
    onChange(next);
  };

  // guest：蝕日侍女在自己的步驟使用吞噬來的技能
  const renderStep = (step, guest = false) => {
    const name = step.name;
    const list = guest ? [maid] : holders(step.roles);
    if (!guest && maid && eaten && list.filter(alive).length > 0 && list.filter(alive).every((s) => s === eaten)) return (
      <><p className="small">{who(list)}</p><p className="inset warn small bold">今晚的技能被 {maid} 號蝕日侍女吞噬，已經在她的步驟使用。這裡照念流程，不能行動。</p></>
    );
    const hush = step.roles.some((x) => mute(x));
    const idle = hush || atRest(list);
    const idleNote = <>
      {hush ? <p className="inset warn small bold">被夢魘恐懼：今晚沒有技能，照常念流程。</p> : idle && list.length > 0 && <p className="inset warn small bold">已出局：照常念流程，但不能行動。</p>}
    </>;

    if (name === '守衛') return (
      <>
        <p className="small">{who(list)}</p>{idleNote}
        {used.lastGuarded && <p className="warn small bold">上一晚守護 {used.lastGuarded} 號，今晚不能連守。</p>}
        <SeatGrid seats={seats} selected={guard} onPick={(s) => toggle('guard', s)} disabled={(s) => deadWhy(s) || (idle ? '—' : '') || (s === used.lastGuarded ? '不能連守' : '')} />
        <p className="muted small">{guard ? `守護 ${guard} 號` : '目前：空守'}</p>
      </>
    );
    if (name === '狼人') {
      const pack = seats.filter((s) => alive(s) && isWolf(s));
      const open = pack.filter((s) => cards(s).some((x) => campOf(x, roleCamps) === 'wolf' && meetsWolves(x)));
      const hidden = pack.filter((s) => !cards(s).some((x) => campOf(x, roleCamps) === 'wolf' && meetsWolves(x)));
      return (
        <>
          {notice('無刀')}
          <p className="small">一起睜眼：{open.length ? who(open) : '沒有'}</p>
          {hidden.length > 0 && <p className="muted small">不見面的狼：{who(hidden)}</p>}
          {open.length === 0 && hidden.length > 0 && <p className="warn small bold">見面的狼都出局了，由不見面的狼繼承刀權。</p>}
          {wolfFear && <p className="inset warn small bold">狼人被夢魘恐懼：今晚無法擊殺，照常念流程。</p>}
          <SeatGrid seats={seats} selected={kill} tone="red" onPick={(s) => set({ kill: kill === s ? null : s, ...(eats('女巫') ? {} : { saved: false }) })} disabled={(s) => deadWhy(s) || (wolfFear ? '—' : '')} />
          <p className="muted small">{kill ? `擊殺 ${kill} 號` : '目前：空刀'}</p>
        </>
      );
    }
    if (name === '女巫') {
      const self = kill && list.includes(kill);
      // 蝕日侍女比狼人先行動，這時還不知道刀口：解藥會救今晚被擊殺的人
      if (guest) return (
        <>
          <label className="check"><input type="checkbox" checked={Boolean(night.saved)} disabled={used.antidote || Boolean(poison)} onChange={(e) => set({ saved: e.target.checked })} />使用解藥{used.antidote ? '（已用過）' : poison ? '（今晚已用毒藥）' : ''}</label>
          <p className="muted small">救今晚被狼人擊殺的人，不能自救。{night.saved && kill === maid ? '今晚被擊殺的是她自己，解藥沒有效果。' : ''}</p>
          <span className="bold">使用毒藥{used.poison ? '（已用過）' : night.saved ? '（今晚已用解藥）' : ''}</span>
          <SeatGrid seats={seats} selected={poison} tone="purple" onPick={(s) => toggle('poison', s)} disabled={(s) => deadWhy(s) || (used.poison || night.saved ? '—' : '')} />
        </>
      );
      const noSave = idle || used.antidote || !kill || Boolean(poison) || (self && !night.selfSave);
      return (
        <>
          <p className="small">{who(list)}</p>{idleNote}
          <div className="inset">
            {used.antidote ? <span className="bold warn">解藥已用過，不告知誰被擊殺</span> : <span className="bold">今晚被擊殺：<span className="danger">{kill ? `${kill} 號` : '無人'}</span></span>}
          </div>
          <label className="check"><input type="checkbox" checked={Boolean(saved)} disabled={noSave} onChange={(e) => set({ saved: e.target.checked })} />使用解藥{used.antidote ? '（已用過）' : poison ? '（今晚已用毒藥）' : ''}</label>
          {self && !used.antidote && <label className="check small muted"><input type="checkbox" checked={Boolean(night.selfSave)} onChange={(e) => set({ selfSave: e.target.checked, saved: false })} />特殊規則：允許女巫自救</label>}
          <span className="bold">使用毒藥{used.poison ? '（已用過）' : saved ? '（今晚已用解藥）' : ''}</span>
          <SeatGrid seats={seats} selected={poison} tone="purple" onPick={(s) => toggle('poison', s)} disabled={(s) => deadWhy(s) || (idle || used.poison || saved ? '—' : '')} />
        </>
      );
    }
    if (name === '預言家') {
      const t = actual(night.check);
      const bad = t && !unsure(t) && looksWolf(t) !== legacy;
      const related = t ? cards(t).flatMap(notesOf).filter((n) => n.includes('查驗') && !n.startsWith('通靈師：')) : [];
      return (
        <>
          <p className="small">{who(list)}</p>{idleNote}
          {legacy && <p className="inset warn small bold">狼外婆的遺志生效：今晚查驗結果顛倒，下面顯示的就是要給預言家看的結果。</p>}
          <SeatGrid seats={seats} selected={night.check} tone={bad ? 'red' : 'green'} onPick={(s) => toggle('check', s)} disabled={(s) => deadWhy(s) || (idle ? '—' : '') || (list.includes(s) ? '自己' : '')} />
          {t && <div className="inset center-text stack"><span className="muted small">{night.check} 號的查驗結果（{moved(night.check) && `交換後實際驗到 ${t} 號，`}{shown(t)}）</span><span className={`bold ${bad ? 'danger' : 'ok'}`} style={{ fontSize: '1.5rem' }}>{unsure(t) ? '？' : bad ? '狼人' : '好人'}</span>{mechNote(t) && <span className="warn small">{mechNote(t)}</span>}
            {related.length > 0 && <ul className="list muted" style={{ textAlign: 'left' }}>{related.map((n) => <li key={n}>{n}</li>)}</ul>}</div>}
        </>
      );
    }
    if (name === '攝夢人') return (
      <>
        <p className="small">{who(list)}</p>{idleNote}
        {used.lastDreamed && <p className="warn small bold">上一晚夢遊者是 {used.lastDreamed} 號，今晚再選同一人會讓他被夢遊出局。</p>}
        <SeatGrid seats={seats} selected={dream} tone="purple" onPick={(s) => toggle('dream', s)} disabled={(s) => deadWhy(s) || (idle ? '—' : '') || (list.includes(s) ? '自己' : '')} />
        <p className={`small ${!dream && !idle ? 'warn bold' : 'muted'}`}>{dream ? `夢遊者：${dream} 號，免疫今晚的傷害` : idle ? '不用選擇' : '每晚必須選擇一名玩家'}</p>
      </>
    );
    if (name === '魔術師' || name === '狼術師') {
      const pair = swaps[name] || [];
      const gone = used.swapped?.[name] || [];
      const pick = (s) => set({ swaps: { ...swaps, [name]: pair.includes(s) ? pair.filter((x) => x !== s) : pair.length < 2 ? [...pair, s] : pair } });
      return (
        <>
          <p className="small">{who(list)}</p>{idleNote}
          <SeatGrid seats={seats} selected={pair} tone="yellow" onPick={pick} disabled={(s) => deadWhy(s) || (idle ? '—' : '') || (gone.includes(s) ? '換過了' : '')} />
          <p className="muted small">{pair.length === 2 ? `交換 ${pair[0]} 號和 ${pair[1]} 號` : pair.length === 1 ? '還要再選一個號碼，只選一個等於不換' : '目前：不交換'}</p>
          <p className="muted small">後面的步驟照玩家說的號碼選，程式會自動換算死訊和查驗結果。</p>
        </>
      );
    }
    if (step.roles.includes('通靈師') && !name.includes('（')) {
      const t = actual(night.psychic);
      const related = t ? notesOf('通靈師').filter((n) => cards(t).some((x) => n.includes(x))) : [];
      return (
        <>
          <p className="small">{who(list)}</p>{idleNote}
          <SeatGrid seats={seats} selected={night.psychic} tone="green" onPick={(s) => toggle('psychic', s)} disabled={(s) => deadWhy(s) || (idle ? '—' : '') || (list.includes(s) ? '自己' : '')} />
          {t && <div className="inset center-text stack"><span className="muted small">{night.psychic} 號的真實身分{moved(night.psychic) && `（交換後實際驗到 ${t} 號）`}</span><span className="bold" style={{ fontSize: '1.5rem', color: CAMP[isMech(t) && learntNow ? campOf(learntNow, roleCamps) : campNow(t)].color }}>{isMech(t) && mechLost ? '？' : seenRole(t) || shown(t)}</span>{mechNote(t) && <span className="warn small">{mechNote(t)}</span>}
            {related.length > 0 && <ul className="list warn" style={{ textAlign: 'left' }}>{related.map((n) => <li key={n}>{n}</li>)}</ul>}</div>}
        </>
      );
    }
    if (step.roles.includes('覺醒預言家')) {
      const pair = night.pair || [];
      const real = pair.map(actual);
      const bad = real.length === 2 && real.some((t) => !unsure(t) && looksWolf(t));
      return (
        <>
          <p className="small">{who(list)}</p>{idleNote}
          <SeatGrid seats={seats} selected={pair} tone={bad ? 'red' : 'green'} onPick={(s) => set({ pair: pair.includes(s) ? pair.filter((x) => x !== s) : pair.length < 2 ? [...pair, s] : pair })} disabled={(s) => deadWhy(s) || (idle ? '—' : '')} />
          {pair.length === 2 ? <div className="inset center-text stack"><span className="muted small">{pair.join('、')} 號之中</span><span className={`bold ${bad ? 'danger' : 'ok'}`} style={{ fontSize: '1.5rem' }}>{bad ? '有狼人' : real.some(unsure) ? '？' : '沒有狼人'}</span>{real.filter(mechNote).map((s) => <span key={s} className="warn small">{mechNote(s)}</span>)}{!bad && !real.every(roleOf) && <span className="warn small">還有人沒填身分，無法判斷</span>}</div> : <p className="muted small">請選兩名存活玩家，可以包含自己</p>}
        </>
      );
    }
    if (step.roles.includes('守墓人')) {
      const e = used.exiled?.day === state.dayNumber - 1 ? used.exiled : null;
      return (
        <>
          <p className="small">{who(list)}</p>{idleNote}
          <div className="inset center-text stack">{state.dayNumber < 2 ? <span className="muted">第二晚才會得到資訊，今晚照念流程。</span> : e ? <><span className="muted small">白天被放逐的 {e.seat} 號是</span><span className={`bold ${e.camp === 'wolf' ? 'danger' : 'ok'}`} style={{ fontSize: '1.5rem' }}>{e.camp === 'wolf' ? '狼人' : '好人'}</span></> : <span className="bold">白天沒有人被放逐，沒有資訊</span>}</div>
        </>
      );
    }
    if (step.roles.includes('熊')) return (
      <>
        <p className="small">{who(list)}</p>
        <p className="muted small">熊是否咆哮要看天亮後誰還在場，會在「結算」自動算好。</p>
      </>
    );
    if (step.roles.includes('九尾妖狐')) return (
      <>
        <p className="small">{who(list)}</p>
        {nine ? <Info label="剩下的尾巴（包含今晚的結算）" tone={tails ? '' : 'danger'}>{tails} 條</Info> : idleNote}
        <p className="muted small">平民出局少 1 條，神職出局少 2 條，狼人出局不變。{seats.some((s) => !alive(s) && !draftRoles[s]) ? '還沒填身分的人沒有算進去。' : ''}</p>
      </>
    );
    const shooter = step.roles.some((x) => ['獵人', '狼王', '覺醒狼王'].includes(x));
    if (name.includes('開槍狀態') || (shooter && !name.includes('確認身分'))) {
      // 其他角色要拿到獵人的技能才有槍：機械狼看學到誰，蝕日侍女看今晚吞噬誰
      const armed = shooter || (step.roles.includes('機械狼') && learnt === '獵人') || (step.roles.includes('蝕日侍女') && eaten && canon(eaten).includes('獵人'));
      const known = shooter || step.roles.some((x) => ['機械狼', '蝕日侍女'].includes(x));
      const own = armed || !known ? list.filter(alive) : [];
      return (
        <>
          <p className="small">{who(list)}</p>{!own.length && idleNote}
          {own.length ? own.map((s) => <Info key={s} label={`${s} 號${roleOf(s)}今晚`} tone={gunNow(s) === '可以開槍' ? 'ok' : 'danger'}>{gunNow(s)}{!known && <span className="small" style={{ display: 'block' }}>（拿到獵人技能時才適用）</span>}</Info>) : <p className="muted small">不用比手勢，照念流程。</p>}
        </>
      );
    }
    if (step.roles.includes('尋香魅影')) {
      const mates = teammates(list);
      const mate = mates[parseInt(String(state.round || '0').slice(0, 8), 16) % (mates.length || 1)];
      const same = (s) => bind.length === 1 && used.lastBound?.includes(s) && used.lastBound.includes(bind[0]);
      return (
        <>
          <p className="small">{who(list)}</p>{idleNote}
          {state.dayNumber === 1 && (packShort ? <p className="warn small bold">{packShort}</p> : mate && <Info label="隨機告訴他一名狼人" color={CAMP.wolf.color}>{mate} 號</Info>)}
          {used.once?.['尋香魅影'] ? <p className="warn small bold">綁定已經生效過，失去技能，照念流程。</p> : (
            <>
              {used.lastBound && <p className="warn small bold">上一晚綁定 {used.lastBound.join('、')} 號，今晚不能選完全相同的兩人。</p>}
              <SeatGrid seats={seats} selected={bind} tone="purple" onPick={(s) => set({ bind: bind.includes(s) ? bind.filter((x) => x !== s) : bind.length < 2 ? [...bind, s] : bind })} disabled={(s) => deadWhy(s) || (idle ? '—' : '') || (same(s) ? '和昨晚相同' : '')} />
              <p className="muted small">{bind.length === 2 ? `綁定 ${bind[0]} 號和 ${bind[1]} 號。到下一晚前，一方出局，另一方會跟隨出局` : bind.length === 1 ? '還要再選一名玩家' : '目前：沒有綁定'}</p>
            </>
          )}
        </>
      );
    }
    if (step.roles.includes('隱狼')) return (
      <>
        <p className="small">{who(list)}</p>{!list.some(alive) && idleNote}
        <p className="small">告訴他隊友的號碼：<b className="danger">{teammates(list).map((s) => `${s} 號${roleOf(s)}`).join('、') || '沒有'}</b></p>{packShort && <p className="warn small bold">{packShort}</p>}
      </>
    );
    if (step.roles.some((x) => ['咒狐', '白痴'].includes(x)) || name.includes('確認身分')) return <><p className="small">{who(list)}</p>{idleNote}<p className="muted small">只確認身分，不用選擇。</p></>;
    if (name === '機械狼' && learnt) {
      const last = mechRule?.noRepeat ? used.last?.[`機械狼${learnt}`] : null;
      const t = actual(mechPick);
      const tips = notesOf('機械狼').filter((n, i, all) => n.startsWith(`${learnt}：`) || (learnt === '狼人' && i > all.findIndex((x) => x.startsWith('狼人：')) && all.findIndex((x) => x.startsWith('狼人：')) >= 0));
      return (
        <>
          <p className="small">{who(list)}</p>{idleNote}
          <p className="warn small bold">已經學習：{learnt}</p>
          {tips.length > 0 && <ul className="list small">{tips.map((n) => <li key={n}>{n}</li>)}</ul>}
          {learnt === '魔術師' || learnt === '狼術師' ? (() => {
            const pair = swaps['狼術師'] || [];
            const gone = used.swapped?.['狼術師'] || [];
            return <><SeatGrid seats={seats} selected={pair} tone="yellow" onPick={(s) => set({ swaps: { ...swaps, 狼術師: pair.includes(s) ? pair.filter((x) => x !== s) : pair.length < 2 ? [...pair, s] : pair } })} disabled={(s) => deadWhy(s) || (idle ? '—' : '') || (gone.includes(s) ? '換過了' : '')} />
              <p className="muted small">{pair.length === 2 ? `交換 ${pair[0]} 號和 ${pair[1]} 號` : '目前：不交換'}</p></>;
          })()
            : learnt === '獵人' ? <p className="muted small">開槍狀態在「機械狼（獵人開槍狀態）」那一步告訴他。</p>
              : learnt === '平民' ? null
                : !mechRule ? <p className="warn small">這個技能不會自動計算，請在「結算」調整。</p>
                  : mechUsed ? <p className="warn small bold">技能已用過，照念流程。</p>
                    : mechRule.blade && packLeft.length > 0 ? <p className="muted small">其他狼人都出局、繼承刀權的當晚，才能額外擊殺一人。</p> : (
                      <>
                        {last && <p className="warn small bold">上一晚守護 {last} 號，今晚不能連守。</p>}
                        <SeatGrid seats={seats} selected={mechPick} tone={mechRule.tone} onPick={(s) => set({ mech: night.mech === s ? null : s })} disabled={(s) => deadWhy(s) || (idle ? '—' : '') || (s === last ? '不能連續' : '') || (mechRule.see && list.includes(s) ? '自己' : '')} />
                        {t && mechRule.see === 'role' && <Info label={`${mechPick} 號的真實身分`} color={CAMP[campNow(t)].color}>{roleOf(t)}</Info>}
                        {t && mechRule.see === 'camp' && <Info label={`${mechPick} 號的查驗結果（${roleOf(t)}）`} tone={looksWolf(t) ? 'danger' : 'ok'}>{looksWolf(t) ? '狼人' : '好人'}</Info>}
                        {!mechRule.see && <p className="muted small">{mechPick ? `${mechRule.verb} ${mechPick} 號${moved(mechPick)}` : `目前：沒有${mechRule.verb}`}</p>}
                      </>
                    )}
        </>
      );
    }
    const single = singleOf(step);
    if (single && !name.includes('狀態')) {
      const rule = SINGLE[single];
      const own = single === '獵魔人' ? huntersOf(step) : list;
      const off = hush || atRest(own);
      const key = steps.find((x) => x.roles.includes(single) && (single !== '獵魔人' || x.name === name)).name; // 「查驗結果」和前面的「查驗」共用
      const result = key !== name;
      const chosen = acts[key];
      const t = actual(chosen);
      const early = rule.from > state.dayNumber;
      const usedUp = (rule.once || rule.never) && used.once?.[single];
      const last = rule.noRepeat && !(guest && single === '流光伯爵') ? used.last?.[single] : null; // 侍女可以庇護前一晚被流光伯爵庇護的人
      const resting = rule.rest && Boolean(used.last?.[single]);
      const past = rule.never ? used.past?.[single] || [] : [];
      const idol = used.idols?.[single];
      const info = roleInfo(single);
      // 潛行者只能選白天放逐時投過的人；沒有票型紀錄就不限制
      const polls = rule.voted ? state.voteHistory.filter((v) => v.type === 'exile' && v.title.startsWith(`第 ${state.dayNumber - 1} 天`)) : [];
      const voted = polls.flatMap((v) => v.records.filter((x) => x.voters.some((y) => own.includes(y.seat))).map((x) => x.target));
      const blocked = early || resting || (rule.voted && state.dayNumber < 2);
      return (
        <>
          <p className="small">{who(own)}</p>{hush || (off && own.length > 0) ? idleNote : null}
          {single === '蝕日侍女' && <p className="small">告訴他隊友：<b className="danger">{teammates(own).map((s) => `${s} 號${roleOf(s)}`).join('、') || '沒有'}</b></p>}
          {single === '蝕日侍女' && packShort && <p className="warn small bold">{packShort}</p>}
          {notice(single)}
          {early && <p className="warn small bold">第 {rule.from} 晚才能{rule.verb}，今晚照念流程。</p>}
          {usedUp && <p className="warn small bold">{idol ? `${single === '混血兒' ? '榜樣' : '偶像'}是 ${idol} 號（${roleOf(idol)}）` : '技能已用過，照念流程。'}</p>}
          {resting && <p className="warn small bold">上一晚已經{rule.verb}，今晚不能連續使用，照念流程。</p>}
          {rule.voted && state.dayNumber < 2 && <p className="warn small bold">白天還沒有放逐投票，今晚照念流程。</p>}
          {rule.voted && !blocked && !usedUp && <p className="small">{polls.length ? `他白天投過：${voted.length ? `${[...new Set(voted)].join('、')} 號` : '沒有投票'}` : '白天沒有票型紀錄，請自行確認他投過誰。'}</p>}
          {last && <p className="warn small bold">上一晚{rule.verb} {last} 號，今晚不能選同一人。</p>}
          {!result && !usedUp && !blocked && <SeatGrid seats={seats} selected={chosen} tone={rule.tone} onPick={(s) => (single === '蝕日侍女' ? devour(key, s) : set({ acts: { ...acts, [key]: chosen === s ? null : s } }))}
            disabled={(s) => deadWhy(s) || (off ? '—' : '') || (rule.noSelf && own.includes(s) ? '自己' : '') || (s === last ? '不能連續' : '') || (past.includes(s) ? '選過了' : '') || (rule.foe && isWolf(s) ? '狼人' : '') || (polls.length && !voted.includes(s) ? '沒投他' : '')} />}
          {rule.see && t && <div className="inset center-text stack"><span className="muted small">{chosen} 號的真實身分{moved(chosen) && `（交換後實際驗到 ${t} 號）`}</span><span className="bold" style={{ fontSize: '1.5rem', color: CAMP[campNow(t)].color }}>{shown(t)}</span>{single === '純白之女' && white && isWolf(white) && <span className="danger bold small">是狼人，今晚出局</span>}</div>}
          {!rule.see && !usedUp && !blocked && <p className="muted small">{chosen ? `${rule.verb} ${chosen} 號${moved(chosen)}` : `目前：沒有${rule.verb}`}</p>}
          {single === '機械狼' && t && (draftRoles[t] ? <p className="small">學到「{canonRole(draftRoles[t])}」，下一晚開始生效。</p> : <p className="warn small bold">{t} 號還沒填身分，填好後才知道學到什麼。</p>)}
          {single === '蝕日侍女' && !guest && t && maid && draftRoles[t] && <div className="stack" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '.8rem' }}><span className="bold">獲得「{roleOf(t)}」的技能，現在使用</span>
            {steps.some((st) => canon(t).some((x) => st.roles.includes(x))) ? renderStep(steps.find((st) => canon(t).some((x) => st.roles.includes(x))), true) : <p className="muted small">這個角色今晚沒有要主動使用的技能。</p>}</div>}
          {single === '夢魘' && t && wolfFear && <p className="warn small bold">恐懼到狼人：狼人今晚無法擊殺。</p>}
          {info?.text && <details className="inset"><summary>{single}的技能</summary><RoleText text={info.text} /></details>}
        </>
      );
    }
    const picks = night.picks?.[name] || [];
    const info = roleInfo(step.roles[0]);
    return (
      <>
        <p className="small">{who(list)}</p>{idleNote}
        {info?.text && <details className="inset"><summary>{step.roles[0]}的技能</summary><RoleText text={info.text} /></details>}
        <span className="muted small">記錄目標（可複選，只給你自己看）：</span>
        <SeatGrid seats={seats} selected={picks} tone="yellow" onPick={(s) => set({ picks: { ...night.picks, [name]: picks.includes(s) ? picks.filter((x) => x !== s) : [...picks, s] } })} disabled={deadWhy} />
        {picks.length > 0 && <p className="small">{who(picks)}</p>}
        <p className="warn small">這個角色造成的出局或保護不會自動計算，請在最後的「結算」調整。</p>
      </>
    );
  };

  const rules = interactions(Object.values(draftRoles));
  const pairs = Object.entries(swaps).filter(([, p]) => p.length === 2);
  const by = (role) => (eats(role) ? `蝕日侍女（吞噬${role}）` : role);
  const log = [
    ...pairs.map(([k, p]) => `${k}：交換 ${p[0]} 號和 ${p[1]} 號`),
    dream && `${by('攝夢人')}：攝夢 ${dream} 號`,
    has('守衛') && `${by('守衛')}：${guard ? `守護 ${guard} 號` : '空守'}`,
    `狼人：${kill ? `擊殺 ${kill} 號` : '空刀'}`,
    has('女巫') && `${by('女巫')}：${saved ? `解藥救 ${kill} 號` : eats('女巫') && night.saved ? '使用解藥，但沒有救到人' : poison ? `毒 ${poison} 號` : '未用藥'}`,
    has('預言家') && `${by('預言家')}：${night.check && !mute('預言家') ? `查驗 ${night.check} 號` : '未查驗'}`,
    night.psychic && !mute('通靈師') && `${by('通靈師')}：查驗 ${night.psychic} 號`,
    fear && `夢魘：恐懼 ${acts[steps.find((st) => st.roles.includes('夢魘')).name]} 號`,
    bindOn && bind.length === 2 && `尋香魅影：綁定 ${bind.join('、')} 號`,
    mechPick && `機械狼（學到${learnt}）：${mechRule.verb} ${mechPick} 號`,
    nine && `九尾妖狐：剩 ${tails} 條尾巴`,
    ...Object.entries(night.picks || {}).filter(([, v]) => v.length).map(([k, v]) => `${k}：${v.join('、')} 號`)
  ].filter(Boolean);
  steps.forEach((st) => { const k = singleOf(st); if (k && k !== '夢魘' && acts[st.name] && !mute(k)) log.push(`${eats(k) ? by(k) : st.name.replace(/（.*）/, '')}：${SINGLE[k].verb} ${acts[st.name]} 號`); });
  if (night.pair?.length === 2) log.push(`覺醒預言家：查驗 ${night.pair.join('、')} 號`);
  const guns = casualties.filter((s) => draftRoles[s] && ['獵人', '狼王'].includes(canonRole(draftRoles[s])));
  // 今晚結束後才知道的事：熊是否咆哮、白天生效的詛咒與禁言
  const after = (s) => alive(s) && !casualties.includes(s);
  const bears = holders(['熊']).filter(after);
  const bear = holders(['熊']).length && !unfilled.length ? (bears.some((b) => bearRoars(b, seats, after, isWolf)) ? 'roar' : bears.length ? 'quiet' : null) : null;
  if (bear) log.push(`熊：${bear === 'roar' ? '咆哮了' : '沒有咆哮'}`);
  const memo = () => {
    const out = { last: {}, once: {}, idols: {}, learned: {}, past: {}, bound: bindOn && bind.length === 2 && !bindDone ? bind.map(actual) : null, lastBound: bindOn && bind.length === 2 ? bind : null, charmed: target('狼美人'), cursed: target('烏鴉'), silenced: target('禁言長老'), bear };
    steps.forEach((st) => {
      const k = singleOf(st);
      if (!k || !acts[st.name] || mute(k) || (k === '機械狼' && learnt)) return;
      const t = actual(acts[st.name]);
      if (SINGLE[k].noRepeat || SINGLE[k].rest) out.last[k] = acts[st.name];
      if (SINGLE[k].never) out.past[k] = acts[st.name];
      if (SINGLE[k].once) out.once[k] = true;
      if (['混血兒', '覺醒孤獨少女'].includes(k)) out.idols[k] = t;
      if (k === '機械狼') { out.learnedSeat = t; if (draftRoles[t]) out.learned[k] = canonRole(draftRoles[t]); }
    });
    if (bounced) out.once['黑蝙蝠'] = true;
    if (bindDone) out.once['尋香魅影'] = true;
    if (mechRule?.once && (learnt === '守衛' ? guardUsed : learnt === '狼人' ? mechOn : mechPick)) out.once[`機械狼${learnt}`] = true;
    if (learnt === '守衛' && mechPick) out.last['機械狼守衛'] = mechPick;
    return out;
  };

  const summary = (
    <>
      <ul className="list">{log.map((l) => <li key={l}>{l}</li>)}</ul>
      {pairs.length > 0 && <p className="small muted">以上是玩家選的號碼，下面的死訊已經換算。</p>}
      {unfilled.length > 0 && <p className="warn small bold">還有 {unfilled.length} 人沒填身分（{unfilled.join('、')} 號），自動算出的結果可能不完整，請自己確認出局的人。</p>}
      {dreamers.length > 0 && !dream && <p className="warn small bold">攝夢人還沒選夢遊者。</p>}
      {notes.map((n) => <p key={n} className="warn small bold">{n}</p>)}
      {both && twice.filter((s) => casualties.includes(s) && playerDualRoles[s]?.lives === 2).map((s) => <p key={s} className="warn small bold">{s} 號同一晚中了兩次傷害，兩條命都會扣掉。</p>)}
      {bear && <p className="inset bold center-text">天亮先公布：{bear === 'roar' ? '熊咆哮了' : '熊沒有咆哮'}</p>}
      <div className="stack">
        <span className="bold">今晚{state.isDualRole ? '受到致命傷害' : '出局'}：<span className={casualties.length ? 'danger' : 'ok'}>{casualties.length ? casualties.map((s) => `${s} 號`).join('、') : '平安夜'}</span></span>
        <span className="muted small">可以直接點座位修改，例如殉情等其他技能造成的結果。</span>
        <SeatGrid seats={seats} selected={casualties} tone="red" onPick={(s) => set({ manual: { ...manual, [s]: !casualties.includes(s) } })} disabled={deadWhy} sub={(s) => (playerDualRoles[s]?.lives === 2 ? `${roleOf(s)}・2 命` : roleOf(s))} />
      </div>
      {guns.map((s) => <p key={s} className="inset small bold">{s} 號{roleOf(s)}：{causes[s] === 'poison' ? '被毒出局，不能開槍' : s === fear ? '被恐懼，不能開槍' : causes[s] === 'follow' ? '跟隨出局，不能開槍' : causes[s] === 'bounce' && canon(s).includes('獵人') ? '被黑蝙蝠反彈出局，不能開槍' : causes[s] === 'dream' && canonRole(draftRoles[s]) === '獵人' ? '被夢遊出局，不能開槍' : '天亮公布死訊後，會提醒你記錄開槍'}</p>)}
      {rules.length > 0 && <details className="inset"><summary>本局角色互動判定（{rules.length}）</summary><ul className="list">{rules.map((r) => <li key={r.text}>{r.text}</li>)}</ul></details>}
    </>
  );
  const election = state.enableSheriff && !state.sheriffElectionDone;

  return (
    <Modal title={`第 ${state.dayNumber} 夜`} icon={<MoonStar size={20} />} onClose={onClose}
      footer={<>
        <button type="button" className="btn" disabled={at === 0} onClick={() => go(at - 1)}>上一步</button>
        {at < steps.length
          ? <button type="button" className="btn primary" onClick={() => go(at + 1)}>下一步</button>
          : <button type="button" className="btn primary" onClick={() => onFinish({ casualties, log, causes, feared: fear, dreamed, twice: twice.filter((s) => casualties.includes(s)), memo: memo() })}>{election ? '天亮，進入警長競選' : '天亮，公布死訊'}</button>}
      </>}>
      <div className="scroll-x" ref={strip}>
        {steps.map((s, i) => <button key={s.name + i} type="button" className={`chip ${i === at ? 'on' : ''}`} onClick={() => go(i)}>{i + 1}. {s.name}</button>)}
        <button type="button" className={`chip ${at === steps.length ? 'on' : ''}`} onClick={() => go(steps.length)}>結算</button>
      </div>
      {step ? (
        <>
          <div className="row between">
            <h2 style={{ fontSize: '1.3rem', color: CAMP[campOf(step.roles[0], roleCamps)].color }}>{scriptOf(step).who}請睜眼{/（(.*)）/.test(step.name) && <span className="muted small" style={{ display: 'block' }}>{/（(.*)）/.exec(step.name)[1]}</span>}</h2>
            {roleInfo(step.roles[0]) && <button type="button" className="btn sm" style={{ flex: 'none' }} onClick={() => onRole(step.roles[0])}>查技能</button>}
          </div>
          <p className="say">{at === 0 && <span className="muted small">先念「天黑請閉眼」</span>}「{scriptOf(step).ask}」</p>
          {onAssign && unfilled.length > 0 && assignable(step).length > 0 && <AssignRow key={step.name} options={assignable(step)} seats={unfilled} onAssign={onAssign} open={!holders(step.roles).length || step.name === '狼人'} />}
          {renderStep(step)}
          <p className="say end">「{scriptOf(step).close}」</p>
        </>
      ) : <>{summary}<p className="say end">「天亮請睜眼」</p></>}
      {at === steps.length && holders(['女巫']).length > 0 && !activeHolder('女巫') && <span className="muted small">女巫已出局。</span>}
    </Modal>
  );
}
