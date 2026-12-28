import { useSyncExternalStore } from 'react';
import builtIn from '../data/handbook.json';
import { parseHandbook } from './handbookParse';
import { load, save } from './storage';

// 社團手冊是唯一的資料來源：版型、角色技能、陣營、夜間順序都從這裡來。
// 先用內建備份讓畫面馬上能用，再到手冊網站抓最新版本；抓不到就沿用舊的。
export const HANDBOOK_URL = 'https://ntnuwsc.github.io/werewolf/';
const CACHE = 'toolbox_handbook_v1';

let data = load(CACHE)?.data?.boards ? load(CACHE).data : builtIn;
let version = { source: data === builtIn ? '內建備份' : '上次同步' };
const listeners = new Set();
const snapshot = () => data;
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const useHandbook = () => useSyncExternalStore(subscribe, snapshot);
export const handbookSource = () => version.source;

export async function refreshHandbook() {
  try {
    const res = await fetch(`${HANDBOOK_URL}index.html`, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const next = parseHandbook(await res.text());
    data = next;
    version = { source: '手冊網站最新版' };
    save(CACHE, { at: Date.now(), data: next });
    listeners.forEach((fn) => fn());
  } catch (e) {
    console.warn('[社團手冊] 無法更新，沿用現有資料：', e.message);
  }
}

/* ---------- 角色 ---------- */
export const canonRole = (name) => data.aliasToRole[name] || name;
export const roleInfo = (name) => data.roles[canonRole(name)] || null;

export const CAMP = {
  wolf: { label: '狼人陣營', short: '狼人', color: 'var(--danger)' },
  god: { label: '神職', short: '神職', color: 'var(--god)' },
  villager: { label: '平民', short: '平民', color: 'var(--text-main)' },
  variable: { label: '變動陣營', short: '變動', color: 'var(--warn)' },
  third: { label: '第三方陣營', short: '第三方', color: 'var(--purple)' }
};
export const CAMP_ORDER = ['wolf', 'god', 'villager', 'variable', 'third'];

export function campOf(name, custom = {}) {
  const info = roleInfo(name);
  if (info) return info.camp;
  if (custom[name]) return custom[name];
  if ((name || '').includes('狼')) return 'wolf';
  return name === '平民' ? 'villager' : 'god';
}
// 計算屠邊時算哪一邊：手冊寫明「占民坑／占神坑」的第三方與變動陣營照手冊算
export function slotCamp(name, custom = {}) {
  const info = roleInfo(name);
  if (info && ['variable', 'third'].includes(info.camp)) {
    const all = info.text + info.notes.join('');
    if (all.includes('占民坑')) return 'villager';
    if (all.includes('占神坑')) return 'god';
  }
  return campOf(name, custom);
}

export const canExplode = (name) => {
  const info = roleInfo(name);
  return !info || !/^[^【。]*不能(自刀、)?自爆/.test(info.text);
};
export const meetsWolves = (name) => {
  const info = roleInfo(name);
  return !info || !info.text.includes('不與狼人見面');
};
// 預言家查驗的顯示結果；隱狼等例外以手冊文字為準
export function seerResult(name, camp) {
  const info = roleInfo(name);
  const hidden = info?.text.includes('【被動：隱匿】') && /被預言家查驗顯示為好人/.test(info.text);
  return camp === 'wolf' && !hidden ? 'wolf' : 'good';
}

export const roleLink = (name) => `${HANDBOOK_URL}#roles/${encodeURIComponent(canonRole(name))}`;
export const boardLink = (name) => `${HANDBOOK_URL}#boards/${encodeURIComponent(name)}`;

// 本局會用到的角色互動判定（所有相關角色都在場才列出，和手冊版型頁的邏輯相同）
export function interactions(roles) {
  const present = new Set(roles.map(canonRole));
  const seen = new Set();
  const list = [];
  present.forEach((r) => (roleInfo(r)?.rules || []).forEach((rule) => {
    const ok = rule.with.length > 0 && rule.with.every((w) => (Array.isArray(w) ? w.some((x) => present.has(x)) : present.has(w)));
    if (ok && !seen.has(rule.text)) { seen.add(rule.text); list.push({ role: r, with: rule.with.flat().filter((x) => present.has(x)), text: rule.text }); }
  }));
  return list;
}

/* ---------- 版型 ---------- */
const repeat = (name, n) => Array.from({ length: n }, () => name);

// 把手冊的版型配置換成發牌設定。多數版型張數等於人數；少數版型要先抽牌
export function boardToDeal(board) {
  const notReal = new Set();
  board.notices.forEach((n) => { const m = /^(.+?)並非真實底牌/.exec(n); if (m) notReal.add(m[1]); });
  const cards = [];
  CAMP_ORDER.forEach((camp) => (board.config[camp] || []).forEach(([name, n]) => { if (!notReal.has(name)) cards.push({ name, camp, n }); }));
  const total = cards.reduce((s, c) => s + c.n, 0);
  const extra = total - board.players;
  let pooled = () => false;
  let note = notReal.size ? `${[...notReal].join('、')}不是實際的牌，發牌時不會發出。轉變後請點該座位調整陣營。` : '';
  if (extra > 0) {
    if (cards.some((c) => c.name === '盜賊')) { pooled = (c) => c.name !== '盜賊'; note = `固定發出盜賊，其餘身分隨機留下 ${extra} 張給盜賊選。`; }
    else { pooled = (c) => c.camp === 'god'; note = `神職隨機留下 ${extra} 張當底牌。`; }
  }
  return {
    configs: cards.map((c) => ({ name: c.name, guaranteed: pooled(c) ? 0 : c.n, pool: pooled(c) ? c.n : 0 })),
    isPool: extra > 0,
    note
  };
}
export const boardRoles = (board) => CAMP_ORDER.flatMap((camp) => (board.config[camp] || []).flatMap(([name, n]) => repeat(name, n)));

/* ---------- 夜間順序 ---------- */
const stepRoles = (step) => step.replace(/（.*?）/g, '').split(/[+＋與]/)
  .map((s) => canonRole(s.trim()))
  .map((s) => (data.roles[s] ? s : canonRole(s.replace(/^第[一二]/, '').replace(/\d$/, '').replace(/第[一二]把槍$/, ''))));

function pickNight(board, first) {
  const list = board.night;
  return list.find((n) => n.label === (first ? '首夜' : '次夜')) || list.find((n) => !n.label) || list[0];
}

export function nightSteps(boardName, roles, first) {
  const board = data.boards.find((b) => b.name === boardName);
  let steps;
  if (board) steps = pickNight(board, first)?.steps || [];
  else {
    // 自訂版型：用手冊所有版型推算每個角色通常排在第幾個
    const pos = {};
    data.boards.forEach((b) => {
      const s = pickNight(b, first)?.steps || [];
      s.forEach((name, i) => { if (!name.includes('（')) (pos[name] ||= []).push(i / s.length); });
    });
    const used = {};
    data.boards.forEach((b) => new Set(boardRoles(b)).forEach((r) => { used[r] = (used[r] || 0) + 1; }));
    const avg = (r) => pos[r].reduce((a, b) => a + b, 0) / pos[r].length;
    const known = [...new Set(roles.map(canonRole))].filter((r) => pos[r] && (r === '狼人' || pos[r].length >= (used[r] || 1) * 0.3));
    if (!known.includes('狼人')) known.push('狼人');
    const unknown = [...new Set(roles)].filter((r) => !data.roles[canonRole(r)]);
    steps = [...known.sort((a, b) => avg(a) - avg(b)), ...unknown];
  }
  if (!steps.includes('狼人') && !steps.some((s) => stepRoles(s).includes('狼人'))) steps = [...steps, '狼人'];
  return steps.map((name) => ({ name, roles: stepRoles(name) }));
}

// 載入時自我檢查：引用不到的角色只提醒，不影響使用
export function checkHandbook() {
  data.boards.forEach((b) => {
    boardRoles(b).forEach((r) => { if (!roleInfo(r)) console.warn(`[社團手冊] 版型「${b.name}」的角色「${r}」找不到說明`); });
    b.category.forEach((c) => { if (!data.categories.includes(c)) console.warn(`[社團手冊] 版型「${b.name}」的分類「${c}」未定義`); });
  });
  Object.entries(data.roles).forEach(([name, r]) => r.rules.forEach((x) => x.with.flat().forEach((w) => {
    if (!data.roles[canonRole(w)]) console.warn(`[社團手冊] 「${name}」互動判定的對象「${w}」不存在`);
  })));
}
export const handbook = () => data;
