// 測試版（npm run build:test，放在 test/）和正式版在同一個網域，儲存名稱和雲端資料都要分開
export const TEST = import.meta.env.MODE === 'test';
export const PREFIX = TEST ? 'toolboxtest_' : 'toolbox_';
// 戰績的雲端備份：社長試過測試版、安全規則也發布後，改成 true 就會出現在正式版
export const BACKUP = TEST;
