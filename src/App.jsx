import { useEffect, useState } from 'react';
import { ArrowLeftRight, Dices, Moon, NotebookPen, ScrollText, Sun, Sunset, Timer, Trophy, VolumeX } from 'lucide-react';
import { Modal } from './components/ui';
import { useStore, useToast, useQuestion, set, get, say } from './lib/store';
import { go, useRoute } from './lib/route';
import { useSeconds, useTimerSound } from './lib/timer';
import { boardLink, checkHandbook, handbook, HANDBOOK_URL, refreshHandbook } from './lib/handbook';
import { pickBoard } from './lib/game';
import { play, useAmbience, usePlaying } from './lib/ambience';
import { flush } from './lib/sheet';
import { useUnsaved } from './lib/storage';
import { useBackup } from './lib/cloud';
import { TEST } from './lib/env';
import { MODES, modeOfTab, setMode } from './lib/mode';
import { ModeModal, ModeStart } from './components/ModeModal';
import TimerPage from './pages/TimerPage';
import WheelPage from './pages/WheelPage';
import NotesPage from './pages/NotesPage';
import DiaryPage from './pages/DiaryPage';
import RecordPage from './pages/RecordPage';

const NAV = [['timer', '計時器', Timer, TimerPage], ['wheel', '轉盤', Dices, WheelPage], ['notes', '私人筆記', NotebookPen, NotesPage], ['diary', '戰績', Trophy, DiaryPage], ['record', '復盤記錄', ScrollText, RecordPage]];
const THEMES = { light: ['淺色', Sun], gray: ['護眼灰', Sunset], dark: ['深色', Moon] };

function MiniTimer() {
  const left = useSeconds();
  const { endAt } = useStore('timer');
  const { warn } = useStore('prefs');
  if (!endAt) return null;
  return <button type="button" className={`chip mini ${left <= warn ? 'danger' : ''}`} onClick={() => go('timer')} aria-label={`計時器剩 ${left} 秒`}><Timer size={14} />{left}</button>;
}

export default function App() {
  const { tab, sub } = useRoute();
  const theme = useStore('theme');
  const game = useStore('game');
  const prefs = useStore('prefs');
  const toast = useToast();
  const question = useQuestion();
  const mode = useStore('mode');
  const [switching, setSwitching] = useState(false);
  useTimerSound();
  useAmbience();
  useBackup();
  const sounding = usePlaying();
  const unsaved = useUnsaved();
  // 復盤記錄在夜晚時自動變暗，避免手機的光照到玩家
  const dim = tab === 'record' && !sub && game.phase === 'night' && prefs.dim;
  useEffect(() => { document.documentElement.dataset.theme = dim ? 'night' : theme; }, [dim, theme]);
  useEffect(() => {
    // 網址可以指定版型：?board=狼王守衛
    const q = new URLSearchParams(window.location.search).get('board') || new URLSearchParams(window.location.hash.split('?')[1] || '').get('board');
    if (q && get().game.phase === 'setup') {
      if (handbook().boards.some((b) => b.name === q)) pickBoard(q); else say(`手冊沒有「${q}」這個版型`);
    }
    refreshHandbook().then(checkHandbook);
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, []);
  // 直接打開筆記或復盤的網址時，換到對應的模式
  const need = modeOfTab(tab);
  const wrong = Boolean(need) && need !== mode;
  useEffect(() => { if (wrong) setMode(need); }, [wrong, need]);
  const order = Object.keys(THEMES);
  const [name, Icon] = THEMES[theme];
  const Page = NAV.find((n) => n[0] === tab)[3];
  return (
    <div className="app toolbox">
      <header className="topbar">
        <h1>狼人殺工具箱</h1>
        <span className="row">
          {tab !== 'timer' && <MiniTimer />}
          {sounding && <button type="button" className="btn sm" onClick={() => play(false)} aria-label="停止環境音"><VolumeX size={15} /></button>}
          {mode && <button type="button" className="btn sm" onClick={() => setSwitching(true)} aria-label={`目前是${MODES[mode].label}模式，點一下切換`}><ArrowLeftRight size={14} />{MODES[mode].label}</button>}
          <a className="btn sm" href={game.board ? boardLink(game.board) : HANDBOOK_URL} target="_blank" rel="noreferrer">手冊</a>
          <button type="button" className="btn sm" onClick={() => set({ theme: order[(order.indexOf(theme) + 1) % 3] })} aria-label={`主題：${name}，點一下切換`} title={name}><Icon size={16} /></button>
        </span>
      </header>
      {TEST && <p className="testbar">測試版：資料和正式版分開，測試完會清掉</p>}
      {unsaved && <p className="alert unsaved" role="alert"><span className="small bold">這支手機存不進資料，重新整理後，剛剛記的會不見。請先用「複製」或「匯出」留一份，再清出瀏覽器的儲存空間，或關掉無痕模式。</span></p>}
      <main className="page">{wrong ? null : mode ? <Page key={mode} sub={sub} /> : <ModeStart />}</main>
      {mode && <nav className="tabbar" aria-label="工具">
        {NAV.filter(([key]) => MODES[mode].tabs.includes(key)).map(([key, label, I]) => <a key={key} href={`#${key}`} aria-current={tab === key ? 'page' : undefined} className={tab === key ? 'on' : ''}><I size={21} />{label}</a>)}
      </nav>}
      {switching && <ModeModal tab={tab} onClose={() => setSwitching(false)} />}
      {question && <Modal title="請確認" z={300} onClose={() => question.answer(false)} footer={<><button type="button" className="btn" onClick={() => question.answer(false)}>取消</button><button type="button" className="btn primary" onClick={() => question.answer(true)}>確定</button></>}><p style={{ lineHeight: 1.7 }}>{question.text}</p></Modal>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
