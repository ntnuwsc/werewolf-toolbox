// localStorage 在無痕模式等情況會失敗，一律包起來，失敗就用預設值
export const load = (key, fallback = null) => {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : JSON.parse(v);
  } catch { return fallback; }
};
export const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 存不了就算了 */ } };
export const drop = (key) => { try { localStorage.removeItem(key); } catch { /* 同上 */ } };
