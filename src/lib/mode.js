import { blankGame, get, set } from './store';
import { pauseTimer } from './timer';

export const MODES = {
  player: { label: '玩家', desc: '計時器、轉盤、私人筆記、個人戰績', tabs: ['timer', 'wheel', 'notes', 'diary'] },
  judge: { label: '上帝', desc: '計時器、轉盤、復盤記錄', tabs: ['timer', 'wheel', 'record'] }
};
// 只有一種模式有的分頁：打開這種網址時直接切到那個模式
export const modeOfTab = (tab) => ({ notes: 'player', diary: 'player', record: 'judge' }[tab] || null);

// 玩家和上帝各有自己的一局，互不影響：上帝記的身分不會出現在玩家的筆記，換回來時也接得上
export function setMode(mode) {
  const s = get();
  if (s.mode === mode) return;
  if (!s.mode) { set({ mode }); return; } // 第一次選，沿用目前這一局
  pauseTimer();
  const { game, undo } = get();
  const back = s.parked[mode];
  set({
    mode, parked: { ...s.parked, [s.mode]: { game, undo }, [mode]: null },
    game: back?.game || blankGame({ seats: game.seats, board: game.board, names: game.names, host: game.host, winRule: game.winRule, sheriff: game.sheriff }),
    undo: back?.undo || []
  });
}
