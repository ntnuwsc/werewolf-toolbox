import { load, save } from './storage';
import { CAMP, campOf } from './handbook';

// 私人筆記的資料。只存在這台裝置，不會送到伺服器
// { board: undefined｜null｜版型名稱, last: 最多看到第幾天, tags: 自訂標記, seats: { 號碼: { role, claim, tags, run, text: { up, d1, d2… } } }, free: { up, d1… } }
const STORE = 'toolbox_notes';
export const EMPTY = { last: 1, tags: [], seats: {}, free: {} };
export const readNotes = (key) => { const n = load(STORE); return n?.key === key && n.data?.seats ? { ...EMPTY, ...n.data } : EMPTY; };
export const writeNotes = (key, data) => save(STORE, { key, data });

// 還不確定是哪個角色時用的模糊身分
export const VAGUE = [['好人', 'var(--ok)'], ['神', CAMP.god.color], ['民', CAMP.villager.color], ['狼', CAMP.wolf.color], ['第三方', CAMP.third.color]];
export const roleColor = (role, custom) => VAGUE.find((v) => v[0] === role)?.[1] || CAMP[campOf(role, custom)].color;
// 標記名稱照社團手冊的術語表
export const TAGS = ['金水', '銀水', '銅水', '查殺', '悍跳', '衝鋒', '倒鉤', '焦點位'];
export const RUN = { up: '上警', quit: '退水' };

export const daysOf = (last) => ['up', ...Array.from({ length: last }, (_, i) => `d${i + 1}`)];
export const dayLabel = (d) => (d === 'up' ? '警上' : `第 ${d.slice(1)} 天`);
export const isBlank = (x) => !x || !(x.role || x.claim || x.run || x.tags?.length || Object.values(x.text || {}).some(Boolean));
