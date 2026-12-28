// 把打包好的單一檔案放到根目錄，GitHub Pages 會直接顯示它
import { copyFile } from 'node:fs/promises';
await copyFile('dist/app.html', 'index.html');
console.log('完成：index.html');
