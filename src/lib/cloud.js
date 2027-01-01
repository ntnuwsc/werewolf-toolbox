import { useEffect, useSyncExternalStore } from 'react';
import { get, set, useStore } from './store';
import { applyCloud, cloudCopy } from './diary';
import { clean, merge, textOf } from './merge';
import { BACKUP, TEST } from './env';

// 個人戰績的雲端備份（選用）。和暗月聯賽共用同一個 Firebase 專案，這些是公開的連線設定，不是密碼；
// 誰能讀寫由安全規則決定：每個人只能讀寫自己的那一份。登入狀態和聯賽分開，登出這裡不會登出聯賽
const CONFIG = { apiKey: 'AIzaSyDvkMdWOtgebqY2gllppb5KPz_F0KG5-z4', authDomain: 'darkmoon-league.firebaseapp.com', projectId: 'darkmoon-league', appId: '1:167854828693:web:03380e57d04e9c2f8eff9c' };
const SDK = 'https://www.gstatic.com/firebasejs/13.2.0';
const FOLDER = TEST ? 'toolboxDiaryTest' : 'toolboxDiary';
export const OFF = { on: false, uid: null, mail: '', rev: 0, at: null }; // uid：手機上的戰績屬於哪個帳號；rev：雲端第幾版

/* ---------- 目前狀況（不用存） ---------- */
let live = { ready: false, busy: false, error: '' };
const fns = new Set();
const tell = (patch) => { live = { ...live, ...patch }; fns.forEach((fn) => fn()); };
export const useCloud = () => useSyncExternalStore((fn) => { fns.add(fn); return () => fns.delete(fn); }, () => live);
const ERRORS = {
  'auth/popup-blocked': '瀏覽器擋住了登入視窗，請允許彈出視窗後再按一次。',
  'auth/network-request-failed': '連不上網路，請稍後再試。',
  'auth/unauthorized-domain': '這個網址還沒有開放登入，請告訴社長。',
  'auth/operation-not-supported-in-this-environment': '這個瀏覽器不能用 Google 登入，請改用 Chrome 或 Safari。',
  'auth/user-disabled': '這個帳號已停用。',
  'permission-denied': '雲端不讓這個帳號存取。可能是安全規則還沒更新，請告訴社長。',
  'resource-exhausted': '今天的雲端用量滿了，明天會自動再備份。',
  'auth/popup-closed-by-user': '登入沒有完成，視窗就關掉了，所以還沒備份。請再按一次登入。',
  'auth/cancelled-popup-request': '登入沒有完成，所以還沒備份。請再按一次登入。',
  'auth/user-cancelled': '登入沒有完成，所以還沒備份。請再按一次登入。',
  'slow': '雲端太久沒有回應，還沒備份完成。稍後會自動再試。',
  'sdk': '載入不了登入功能。請確認網路，重新整理後再試。',
  'broken': '雲端的資料讀不出來，先不覆蓋它。請告訴社長。'
};
// 認不得的錯誤把代碼一起顯示，回報時才查得到
const explain = (e) => ERRORS[e?.code] || (navigator.onLine === false ? '現在沒有網路，連上後會自動備份。' : `連不上雲端，稍後會自動再試。（${e?.code || e?.name || '不明'}）`);
// 雲端太久沒回應就當作失敗，不要一直停在「備份中」
const soon = (job, ms = 20000) => { let t; return Promise.race([job, new Promise((ok, no) => { t = setTimeout(() => no(Object.assign(new Error('slow'), { code: 'slow' })), ms); })]).finally(() => clearTimeout(t)); };

/* ---------- 連線 ---------- */
let sdk = null;
export function loadSdk() {
  sdk ||= (async () => {
    try {
      const [app, auth, db] = await Promise.all(['app', 'auth', 'firestore-lite'].map((m) => import(/* @vite-ignore */ `${SDK}/firebase-${m}.js`)));
      const a = app.initializeApp(CONFIG, 'toolbox');
      const user = auth.getAuth(a);
      await user.authStateReady();
      tell({ ready: true });
      return { auth, db, user, store: db.getFirestore(a) };
    } catch (e) { sdk = null; throw Object.assign(new Error('sdk'), { code: 'sdk', cause: e }); }
  })();
  return sdk;
}
const place = (s, uid) => s.db.doc(s.store, FOLDER, uid);

/* ---------- 備份 ---------- */
let running = null;
let again = false;
let synced = ''; // 上次和雲端一致時的內容，沒有變就不用再連
let lastTry = 0;
const read = (snap) => {
  try { const v = JSON.parse(snap.data().data); if (Array.isArray(v.games)) return clean(v); } catch { /* 下面一起處理 */ }
  throw Object.assign(new Error('broken'), { code: 'broken' });
};
async function work() {
  const s = await loadSdk();
  const { uid, rev } = get().cloud;
  const user = s.user.currentUser;
  if (!user || user.uid !== uid) { set({ cloud: { ...get().cloud, on: false, rev: 0 } }); tell({ error: '登入已經過期，請重新登入，才會繼續備份。' }); return; }
  const first = rev === 0;
  const ref = place(s, uid);
  const r = await s.db.runTransaction(s.store, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists() && !first) return { removed: true };
    const old = snap.exists() ? read(snap) : { games: [], gone: {} };
    const next = merge(old, cloudCopy(), first);
    const now = snap.exists() ? snap.data().rev : 0;
    if (snap.exists() && textOf(old) === textOf(next)) return { next, rev: now };
    tx.set(ref, { data: textOf(next), count: next.games.length, rev: now + 1, updatedAt: s.db.serverTimestamp() });
    return { next, rev: now + 1 };
  });
  if (get().cloud.uid !== uid || !get().cloud.on) return; // 等待時已經登出
  if (r.removed) { set({ cloud: OFF }); tell({ error: '雲端備份已經在別的裝置刪除。這支手機的戰績還在，要繼續備份請再登入。' }); return; }
  // 等待時可能又記了一局，和最新的手機資料再合一次
  const final = merge(r.next, cloudCopy(), first);
  synced = textOf(r.next);
  applyCloud(final);
  if (textOf(final) !== synced) again = true;
  set({ cloud: { ...get().cloud, rev: r.rev, at: Date.now() } });
  tell({ error: '' });
}
export function sync() {
  if (!BACKUP || !get().cloud.on) return Promise.resolve();
  if (running) { again = true; return running; }
  lastTry = Date.now();
  tell({ busy: true });
  running = (async () => {
    let turns = 0;
    do { again = false; turns += 1; try { await soon(work()); } catch (e) { tell({ error: explain(e) }); break; } } while (again && get().cloud.on && turns < 5);
  })().finally(() => { running = null; tell({ busy: false }); });
  return running;
}

/* ---------- 登入與登出 ---------- */
// 要在按下按鈕的當下開視窗，所以 SDK 要先載入好（打開視窗時就載入）。回傳 null：取消或失敗
export async function signIn() {
  tell({ error: '', busy: true });
  try {
    const s = await loadSdk();
    const provider = new s.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return (await s.auth.signInWithPopup(s.user, provider)).user;
  } catch (e) { tell({ error: explain(e) }); return null; } finally { tell({ busy: false }); }
}
// 手機上的戰績是另一個帳號的，要先問使用者怎麼處理
export const otherOwner = (user) => Boolean(get().cloud.uid) && get().cloud.uid !== user.uid && get().diary.length > 0;
// fresh：先移除手機上的戰績，只用這個帳號的
export async function begin(user, fresh = false) {
  await running;
  if (fresh) set({ diary: [], gone: {} });
  else if (get().cloud.uid && get().cloud.uid !== user.uid) set({ gone: {} }); // 別人的刪除紀錄不帶過來
  set({ cloud: { ...OFF, on: true, uid: user.uid, mail: user.email || '' } });
  await sync();
  // 第一次就失敗：不算已登入，要使用者再按一次
  if (live.error && !get().cloud.at) { set({ cloud: { ...get().cloud, on: false } }); tell({ error: live.error.replace('稍後會自動再試', '請稍後再按一次登入') }); }
  return get().cloud.on;
}
const leave = async () => { try { const s = await loadSdk(); await s.auth.signOut(s.user); } catch { /* 沒網路時，這支手機先停用備份 */ } };
// wipe：把手機上的戰績一起移除（借別人的手機時用）
export async function signOut(wipe = false) {
  const { uid } = get().cloud;
  set({ cloud: { ...OFF, uid: wipe ? null : uid } });
  if (wipe) set({ diary: [], gone: {} });
  synced = '';
  tell({ error: '' });
  await leave();
}
export const pending = () => textOf(clean(cloudCopy())) !== synced;
export async function removeCloud() {
  await running;
  tell({ busy: true, error: '' });
  try {
    const s = await loadSdk();
    await s.db.deleteDoc(place(s, get().cloud.uid));
    set({ cloud: OFF });
    synced = '';
    await leave();
    return true;
  } catch (e) { tell({ error: explain(e) }); return false; } finally { tell({ busy: false }); }
}

/* ---------- 自動備份 ---------- */
// 打開時、記完 2 秒後、恢復連線時、切回這一頁時
export function useBackup() {
  const diary = useStore('diary');
  const { on } = useStore('cloud');
  useEffect(() => {
    if (!on) return undefined;
    const back = () => { if (document.visibilityState === 'hidden') { if (pending()) sync(); } else if (Date.now() - lastTry > 60000) sync(); };
    sync();
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', back);
    return () => { window.removeEventListener('online', sync); document.removeEventListener('visibilitychange', back); };
  }, [on]);
  useEffect(() => {
    if (!on || (synced && !pending())) return undefined;
    const t = setTimeout(() => { if (pending()) sync(); }, 2000);
    return () => clearTimeout(t);
  }, [diary, on]);
}
