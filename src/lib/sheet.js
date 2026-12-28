import { get, set } from './store';

// 社團試算表。網址等於寫入權限，只存在法官自己的裝置，不寫在程式裡
export const validUrl = (u) => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u);

async function call(payload, url = get().sheet.url) {
  // 不設定 Content-Type，瀏覽器才不會先送出試算表無法回應的預檢請求
  const res = await fetch(url, { method: 'POST', body: JSON.stringify(payload), signal: AbortSignal.timeout?.(25000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || '試算表沒有接受');
  return data;
}
export async function connect(url) {
  const { names } = await call({ type: 'roster' }, url);
  set({ sheet: { ...get().sheet, url, roster: names || [] } });
  flush();
  return (names || []).length;
}
const mark = (item, patch) => set({ history: get().history.map((h) => (h === item ? { ...h, ...patch } : h)) });

// 把還沒送出的都送出去。開啟網頁、恢復連線、結束一局時都會執行
let busy = false;
let again = false;
export async function flush() {
  if (busy) { again = true; return; }
  if (!get().sheet.url || !navigator.onLine) return;
  busy = true;
  try {
    for (const id of [...get().sheet.voids]) {
      await call({ type: 'void', id });
      set({ sheet: { ...get().sheet, voids: get().sheet.voids.filter((x) => x !== id) } });
    }
    for (const item of get().history.filter((h) => ['wait', 'fail'].includes(h.sync))) {
      try { await call(item.record); mark(item, { sync: 'saved', error: '' }); } catch (e) { mark(item, { sync: 'fail', error: e.message }); }
    }
  } catch (e) { console.warn('[試算表]', e.message); }
  busy = false;
  if (again) { again = false; flush(); }
}
export const resend = (id) => { set({ history: get().history.map((h) => (h.id === id ? { ...h, sync: 'wait' } : h)) }); flush(); };
export const SYNC = { off: '沒有存進試算表', wait: '等待存進試算表', fail: '還沒存進試算表', saved: '已存進試算表' };
