// 測試版（npm run build:test，放在 test/）和正式版在同一個網域，儲存名稱和雲端資料都要分開
export const TEST = import.meta.env.MODE === 'test';
export const PREFIX = TEST ? 'toolboxtest_' : 'toolbox_';
// 戰績的雲端備份。1.6 版起正式版也有；改成 false 可以整個關掉
export const BACKUP = true;
