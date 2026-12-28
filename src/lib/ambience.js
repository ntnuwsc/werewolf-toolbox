import { useEffect, useSyncExternalStore } from 'react';
import { get, set, useStore } from './store';
import { resumeSound, setAmbienceVolume, startAmbience, stopAmbience } from './sound';

// 夜間環境音。種類、音量、是否自動播放存在個人設定；有沒有在播只存在記憶體
let playing = false;
const fns = new Set();
export const usePlaying = () => useSyncExternalStore((fn) => { fns.add(fn); return () => fns.delete(fn); }, () => playing);
export function play(on) {
  playing = on;
  const { ambience: a } = get().prefs;
  if (on) startAmbience(a.kind, a.volume); else stopAmbience();
  fns.forEach((fn) => fn());
}
export function setAmbience(patch) {
  const { prefs } = get();
  set({ prefs: { ...prefs, ambience: { ...prefs.ambience, ...patch } } });
  if (!playing) return;
  if (patch.kind) play(true); else if ('volume' in patch) setAmbienceVolume(patch.volume);
}
// 入夜自動播放、天亮自動停。只掛一次，切到其他工具時不會中斷
export function useAmbience() {
  const night = useStore('game').phase === 'night';
  useEffect(() => {
    if (!night) return undefined;
    if (get().prefs.ambience.auto && !playing) play(true);
    return () => { if (playing) play(false); };
  }, [night]);
  useEffect(() => {
    // 重新整理後，瀏覽器要等使用者碰一下畫面才准出聲
    window.addEventListener('pointerup', resumeSound);
    return () => window.removeEventListener('pointerup', resumeSound);
  }, []);
}
