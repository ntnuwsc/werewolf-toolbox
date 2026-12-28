export const clock = (s) => (s >= 60 ? `${Math.floor(s / 60)} 分${s % 60 ? ` ${s % 60} 秒` : ''}` : `${s} 秒`);
export const percent = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');
