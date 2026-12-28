// 把打包好的單一檔案放到根目錄，GitHub Pages 會直接顯示它
import { readFile, writeFile } from 'node:fs/promises';
// 圖示和離線設定是旁邊的小檔案；少了它們，網頁本身仍然能用
const links = '<link rel="icon" type="image/png" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-192.png">\n<link rel="manifest" href="manifest.webmanifest">\n';
const html = await readFile('dist/app.html', 'utf8');
await writeFile('index.html', html.replace('</title>', () => `</title>\n${links}`));
console.log('完成：index.html');
