// 重新產生內建的手冊備份（網路讀不到手冊時使用）。
// 用法：node scripts/sync-handbook.mjs [手冊 index.html 的路徑或網址]
import { readFile, writeFile } from 'node:fs/promises';
import { parseHandbook } from '../src/lib/handbookParse.js';

const source = process.argv[2] || 'https://ntnuwsc.github.io/werewolf/index.html';
const html = /^https?:/.test(source) ? await (await fetch(source)).text() : await readFile(source, 'utf8');
const data = parseHandbook(html);
await writeFile(new URL('../src/data/handbook.json', import.meta.url), JSON.stringify(data));
console.log(`完成：${data.boards.length} 個版型、${Object.keys(data.roles).length} 個角色`);
