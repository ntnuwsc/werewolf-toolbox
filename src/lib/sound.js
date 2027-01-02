let ctx;
// 所有聲音都先經過這裡再出去：可以放得比較大聲，又不會因為超過上限而破音
let out = null;
function speaker() {
  if (out?.context === ctx) return out;
  out = ctx.createGain();
  out.gain.value = 0.25;
  const limit = ctx.createWaveShaper();
  limit.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * 4) * 0.95);
  out.connect(limit).connect(ctx.destination);
  return out;
}
export function playSound(freq = 440, type = 'sine', duration = 0.12) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    // 前六成維持最大聲再收尾，現場吵的時候才聽得到
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(1.5, now + 0.008);
    gain.gain.setValueAtTime(1.5, now + duration * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(speaker());
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch { /* 裝置不支援音效 */ }
}
export const resumeSound = () => { try { if (ctx?.state === 'suspended') ctx.resume(); } catch { /* 裝置不支援音效 */ } };
export function vibrate(pattern = [80, 60, 80]) {
  try { navigator.vibrate?.(pattern); } catch { /* iPhone 不支援震動 */ }
}

/* 夜間環境音：直接用程式合成的噪音，沒有音檔，也沒有版權問題。用來蓋掉走動和比手勢的聲音 */
export const AMBIENCE = { off: '關閉', rain: '雨聲', waves: '海浪', noise: '白噪音' };
const LOUD = { rain: 4, waves: 3.4, noise: 3 }; // 各種聲音本身大小不同，調成聽起來差不多
let playing = null;
export function stopAmbience() {
  if (!playing) return;
  const { gain, nodes } = playing;
  playing = null;
  try {
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    setTimeout(() => nodes.forEach((n) => { try { n.stop(); } catch { /* 已停止 */ } }), 1500);
  } catch { /* 裝置不支援音效 */ }
}
export function startAmbience(kind, volume = 0.5) {
  stopAmbience();
  if (!kind || kind === 'off' || !AMBIENCE[kind]) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let low = 0;
    for (let i = 0; i < data.length; i++) { const white = Math.random() * 2 - 1; low = (low + 0.03 * white) / 1.03; data[i] = kind === 'waves' ? low * 3 + white * 0.12 : white * 0.35; }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = kind === 'rain' ? 'bandpass' : 'lowpass';
    filter.frequency.value = { rain: 1800, waves: 1600, noise: 6000 }[kind];
    filter.Q.value = 0.4;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(volume * LOUD[kind], ctx.currentTime, 0.6);
    const nodes = [src];
    let last = filter;
    if (kind === 'waves') {
      const swell = ctx.createGain();
      swell.gain.value = 0.6;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.12;
      const depth = ctx.createGain();
      depth.gain.value = 0.38;
      lfo.connect(depth).connect(swell.gain);
      lfo.start();
      nodes.push(lfo);
      filter.connect(swell);
      last = swell;
    }
    src.connect(filter);
    last.connect(gain).connect(speaker());
    src.start();
    playing = { gain, nodes, loud: LOUD[kind] };
  } catch { /* 裝置不支援音效 */ }
}
export const setAmbienceVolume = (v) => { try { playing?.gain.gain.setTargetAtTime(v * playing.loud, ctx.currentTime, 0.1); } catch { /* 同上 */ } };
