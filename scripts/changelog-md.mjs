// 產生專案文件用的更新日誌：node scripts/changelog-md.mjs
import { GROUPS, UPDATES } from '../src/data/changelog.js';
console.log(['# 狼人殺工具箱更新日誌', '', '最新的在最上面。工具箱裡的「更新日誌」和這份內容相同，都由 `src/data/changelog.js` 產生。', '',
  ...UPDATES.flatMap((u) => [`## ${u.version}　${u.title}（${u.date}）`, '', ...GROUPS.filter(([k]) => u[k]).flatMap(([k, l]) => [`**${l}**`, '', ...u[k].map((x) => `- ${x}`), ''])])].join('\n'));
