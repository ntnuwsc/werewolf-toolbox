// 比對工具箱和輔助程式：共用的規則檔應該完全相同，列出不同的地方。
// 用法：node scripts/compare.mjs [werewolf-system 的資料夾]
// 每次修改工具箱前先執行。有不同時，先看輔助程式新增了什麼，搬過來再繼續
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const other = resolve(process.argv[2] || '../werewolf-system');
const here = resolve(import.meta.dirname, '..');
if (!existsSync(`${other}/client/src`)) { console.error(`找不到輔助程式：${other}\n請先取得 ntnuwsc/werewolf-system 的最新版，再把資料夾路徑放在後面。`); process.exit(2); }
const read = (p) => (existsSync(p) ? readFileSync(p, 'utf8').replace(/\r\n/g, '\n').trim() : null);

// 一定要相同的檔案：規則、計票、口白、試算表、手冊備份
const same = ['lib/night.js', 'lib/votes.js', 'lib/script.js', 'lib/format.js', 'components/ui.jsx', 'components/LogList.jsx', 'data/handbook.json'];
let bad = 0;
const check = (label, a, b) => { const ok = a !== null && a === b; if (!ok) bad += 1; console.log(`${ok ? '相同　' : '不同　'} ${label}${a === null ? '（工具箱沒有）' : b === null ? '（輔助程式沒有）' : ''}`); };
same.forEach((f) => check(f, read(`${here}/src/${f}`), read(`${other}/client/src/${f}`)));
check('sheet/Code.gs', read(`${here}/sheet/Code.gs`), read(`${other}/sheet/Code.gs`));

// 夜間流程的畫面兩邊本來就有差別（實體牌要邊叫邊填身分），只檢查輔助程式這個檔案有沒有更新過
const { createHash } = await import('node:crypto');
const sum = (t) => createHash('sha256').update(t).digest('hex').slice(0, 12);
const seen = JSON.parse(read(`${here}/scripts/compare.json`) || '{}');
// 畫面會不同、要人看過才算對齊的檔案。看完並搬過來後，加 --done 記下來
const watch = ['client/src/components/NightWizardModal.jsx', 'client/src/components/VotePanel.jsx', 'client/src/components/RolePicker.jsx', 'client/src/lib/handbook.js', 'client/src/lib/handbookParse.js', 'client/src/lib/notes.js', 'client/src/lib/report.js', 'client/src/lib/storage.js', 'server/index.js'];
const now = Object.fromEntries(watch.map((f) => [f, sum(read(`${other}/${f}`) || '')]));
if (process.argv.includes('--done')) { const { writeFileSync } = await import('node:fs'); writeFileSync(`${here}/scripts/compare.json`, `${JSON.stringify(now, null, 2)}\n`); console.log('已記下輔助程式目前的版本'); }
else watch.forEach((f) => { const ok = seen[f] === now[f]; if (!ok) bad += 1; console.log(`${ok ? '沒更新' : '有更新'} ${f}`); });
console.log(bad ? `\n有 ${bad} 個地方要看。` : '\n兩邊一致。');
process.exit(bad ? 1 : 0);
