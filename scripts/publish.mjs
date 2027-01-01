// 把打包好的單一檔案放到根目錄，GitHub Pages 會直接顯示它。加上 test 時，放到 test/ 當測試版
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const test = process.argv[2] === 'test';
// 圖示和離線設定是旁邊的小檔案；少了它們，網頁本身仍然能用。測試版不做離線，也不讓搜尋引擎收錄
const links = test
  ? '<meta name="robots" content="noindex">\n<link rel="icon" type="image/png" href="../icon-192.png">\n'
  : '<link rel="icon" type="image/png" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-192.png">\n<link rel="manifest" href="manifest.webmanifest">\n';
const html = await readFile(test ? 'dist-test/app.html' : 'dist/app.html', 'utf8');
const out = test ? 'test/index.html' : 'index.html';
if (test) await mkdir('test', { recursive: true });
await writeFile(out, html.replace('</title>', () => `${test ? '（測試版）' : ''}</title>\n${links}`));
console.log(`完成：${out}`);
