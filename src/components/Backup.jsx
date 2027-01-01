import { useEffect, useState } from 'react';
import { Cloud, CloudOff } from 'lucide-react';
import { Modal } from './ui';
import { ask, say, useStore } from '../lib/store';
import { TEST } from '../lib/env';
import { inApp, outside } from '../lib/carry';
import { begin, loadSdk, otherOwner, pending, removeCloud, signIn, signOut, sync, useCloud } from '../lib/cloud';

const LEAGUE = 'https://ntnuwsc.github.io/werewolf/league.html';
const clock = (t) => new Date(t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

const Privacy = () => (
  <details className="inset small"><summary>會存哪些資料</summary>
    <ul className="list">
      <li>每一局的日期、版型、身分、勝敗，還有你選填的號碼、首夜出局、當過警長、放逐票和備註。備註請不要寫別人的真實姓名。</li>
      <li>私人筆記不會上傳，只留在原本的手機。</li>
      <li>資料存在社團的 Firebase（Google 的雲端服務）。登入時 Firebase 會記下你的 Google 名字和信箱，用來認出是你。</li>
      <li>在網頁上只有你看得到自己的戰績，聯賽管理者也看不到。管理 Firebase 後台的社長技術上可以看到，但不會拿來用。</li>
      <li>不會算進社團統計或暗月聯賽。你可以隨時在這裡刪除雲端備份。</li>
    </ul>
    <p className="small"><a href={TEST ? '../privacy.html' : 'privacy.html'} target="_blank" rel="noreferrer">完整的隱私權說明</a></p>
  </details>
);

function SignedOut({ onClose }) {
  const live = useCloud();
  const diary = useStore('diary');
  const [user, setUser] = useState(null); // 登入了，但手機上的戰績是另一個帳號的
  const [bad, setBad] = useState(false);
  const app = inApp();
  const out = outside(diary);
  useEffect(() => { loadSdk().catch(() => setBad(true)); }, []);
  const go = async (u, fresh) => { if (await begin(u, fresh)) { say('登入成功，已自動備份'); onClose(); } else setUser(null); };
  const login = async () => { const u = await signIn(); if (!u) return; if (otherOwner(u)) setUser(u); else await go(u, false); };
  if (user) return (
    <>
      <p>這支手機上的 {diary.length} 局是另一個帳號的戰績。要怎麼處理？</p>
      <button type="button" className="btn" disabled={live.busy} onClick={() => go(user, true)}>只用 {user.email} 的戰績</button>
      <p className="muted small">手機上原本的會移除。原本帳號已經備份的不受影響。</p>
      <button type="button" className="btn" disabled={live.busy} onClick={() => go(user, false)}>合併進 {user.email}</button>
      <p className="muted small">兩邊其實都是你的戰績時選這個。</p>
    </>
  );
  return (
    <>
      <p>登入後，戰績會自動備份。換手機時再登入一次就會回來，兩支手機的紀錄會合在一起。</p>
      <p className="muted small">不登入也可以照常記，其他功能都不用登入。</p>
      {app ? (
        <div className="alert">
          <span className="bold">{app === 'line' ? '在 LINE 裡面不能用 Google 登入。' : '在這個程式裡面可能不能用 Google 登入，請改用 Chrome 或 Safari 打開。'}</span>
          {app === 'line' && <a className="btn primary" href={out.href}>用瀏覽器開啟{out.carried ? `，並帶過去 ${out.carried} 局` : ''}</a>}
          {diary.length > 0 && !(app === 'line' && out.carried) && <span className="small">這裡的戰績不會跟過去。先在戰績頁按「複製文字」，到瀏覽器的「記一局」貼上。</span>}
        </div>
      ) : <button type="button" className="btn primary big" disabled={!live.ready || live.busy} onClick={login}>{live.busy ? '處理中…' : live.ready || bad ? '用 Google 登入' : '準備中…'}</button>}
      {bad && <p className="danger small bold">載入不了登入功能。請確認網路，重新整理後再試。</p>}
      {live.error && <p className="danger small bold" role="alert">{live.error}</p>}
      <p className="inset small">以前用 Email 和密碼登入過暗月聯賽的人，請先到<a href={LEAGUE} target="_blank" rel="noreferrer">聯賽網頁</a>用 Email 登入、按「連結 Google」，再回來這裡登入。不然聯賽原本的密碼可能會失效。</p>
      <Privacy />
    </>
  );
}

function SignedIn({ onClose }) {
  const live = useCloud();
  const cloud = useStore('cloud');
  const out = async (wipe) => {
    if (pending()) await sync();
    const late = pending();
    if (!(await ask(wipe ? `${late ? '最近的紀錄還沒備份，移除後就找不回來。' : '雲端的備份會留著，下次登入就會回來。'}確定登出，並移除這支手機上的戰績和筆記內容？` : `${late ? '最近的紀錄還沒備份。' : ''}登出後不會再備份，戰績仍留在這支手機。確定登出？`))) return;
    await signOut(wipe); say('已登出'); onClose();
  };
  const erase = async () => {
    if (!(await ask('確定刪除雲端備份？這支手機上的戰績會留著，其他登入過的手機也會停止備份。刪除後無法復原。'))) return;
    if (await removeCloud()) { say('已刪除雲端備份'); onClose(); }
  };
  return (
    <>
      <div className="inset stack"><span className="bold">{cloud.mail || '已登入'}</span><span className="small muted">{live.busy ? '備份中…' : cloud.at ? `已自動備份，上次是 ${clock(cloud.at)}` : '還沒備份成功'}</span></div>
      {live.error && <p className="danger small bold" role="alert">{live.error}</p>}
      <button type="button" className="btn primary" disabled={live.busy} onClick={async () => { await sync(); if (!pending()) say('已備份'); }}>現在備份</button>
      <p className="muted small">平常會自動備份，不用按。</p>
      <button type="button" className="btn" disabled={live.busy} onClick={() => out(false)}>登出，戰績留在這支手機</button>
      <button type="button" className="btn" disabled={live.busy} onClick={() => out(true)}>登出，並移除這支手機的戰績</button>
      <p className="muted small">用別人的手機登入時選這個。</p>
      <button type="button" className="btn danger" disabled={live.busy} onClick={erase}>刪除雲端備份</button>
      <Privacy />
    </>
  );
}

// 戰績頁最上面的備份狀況：一定要看得出來有沒有備份成功
export default function BackupLine() {
  const live = useCloud();
  const cloud = useStore('cloud');
  const diary = useStore('diary');
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const good = cloud.on && cloud.at && !live.error;
  const text = live.error || (!cloud.on ? '還沒備份，只存在這支手機' : !cloud.at ? '備份中…' : `已自動備份 ${diary.length} 局・${clock(cloud.at)}`);
  return (
    <>
      <div className="row between backup" role="status">
        <span className={`row small ${good ? 'ok bold' : live.error ? 'warn bold' : 'muted'}`}>{cloud.on ? <Cloud size={16} /> : <CloudOff size={16} />}<span>{text}</span></span>
        <button type="button" className="btn sm" onClick={() => setOpen(true)}>{cloud.on ? '備份設定' : '用 Google 登入備份'}</button>
      </div>
      {open && <Modal title="戰績備份" icon={<Cloud size={20} />} onClose={close}>{cloud.on ? <SignedIn onClose={close} /> : <SignedOut onClose={close} />}</Modal>}
    </>
  );
}
