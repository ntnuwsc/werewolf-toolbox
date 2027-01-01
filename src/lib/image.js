import { say } from './store';

// 把圖片交給使用者：手機開分享選單，不能分享就下載
export async function giveImage(blob, name) {
  try {
    const file = new File([blob], `${name}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    say('圖片已下載');
  } catch (e) { if (e.name !== 'AbortError') say(`圖片存不了：${e.message}`); }
}
export const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
export const toBlob = (canvas) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('無法產生圖片'))), 'image/png'));
