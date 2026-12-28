/**
 * 狼人殺輔助程式、狼人殺工具箱 → 社團試算表（兩邊共用同一份）
 * 貼到試算表的「擴充功能 → Apps Script」，部署成網頁應用程式
 * （執行身分：我；誰可以存取：所有人），再把網址（/exec 結尾）：
 * 1. 工具箱：貼到法官裝置的「復盤記錄 → 連接試算表」。
 * 2. 輔助程式：填到伺服器的環境變數 RECORD_URL。
 * 這個網址等於寫入權限，不要公開。
 */
const TABS = {
  對局: ['對局編號', '日期', '版型', '人數', '規則', '天數', '勝方', '結束原因', '桌名', '法官', '時長（分）'],
  玩家紀錄: ['對局編號', '日期', '版型', '座位', '名字', '社員', '身分', '陣營', '結果', '勝（1）負（0）', '發言秒數', '放逐投票次數', '投中狼人次數'],
  復盤: ['對局編號', '日期', '版型', '法官', '復盤內容'],
  名冊: ['名字', '備註'],
  統計: []
};
const WINNER = { good: '好人', wolves: '狼人', third: '第三方' };
const CAMP = { wolf: '狼人', god: '神職', villager: '平民', third: '第三方', variable: '變動' };

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const data = JSON.parse(e.postData.contents);
    const book = setup();
    if (data.type === 'game') saveGame(book, data);
    else if (data.type === 'void') removeGame(book, data.id);
    else if (data.type === 'history') return reply({ ok: true, games: history(book) });
    else if (data.type === 'roster') return reply({ ok: true, names: roster(book) });
    else throw new Error('不認得的類型');
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return ContentService.createTextOutput('狼人殺社團試算表連線正常');
}

// 第一次使用時自動建立分頁，也可以在 Apps Script 手動執行一次
function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach((name) => {
    if (book.getSheetByName(name)) return;
    const sheet = book.insertSheet(name);
    if (TABS[name].length) {
      sheet.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold');
      sheet.setFrozenRows(1);
    } else {
      // 出席場數、勝場、勝率由「玩家紀錄」自動算出，不用手動填
      sheet.getRange(1, 1).setFormula('=QUERY(\'玩家紀錄\'!A:J, "select E, count(E), sum(J), avg(J) where E is not null group by E order by count(E) desc label E \'名字\', count(E) \'場數\', sum(J) \'勝場\', avg(J) \'勝率\' format avg(J) \'0%\'", 1)');
      sheet.setFrozenRows(1);
    }
  });
  return book;
}

function saveGame(book, g) {
  removeGame(book, g.id);
  const members = new Set(roster(book));
  const when = new Date(g.at);
  append(book.getSheetByName('對局'), [[g.id, when, safe(g.board), g.seats, (g.winRule === 'all_kill' ? '屠城' : '屠邊') + (g.dual ? '・雙身分' : ''), g.days || '', WINNER[g.winner] || '', safe(g.reason), safe(g.label), safe(g.host), g.minutes || '']]);
  append(book.getSheetByName('玩家紀錄'), g.players.map((p) => [
    g.id, when, safe(g.board), p.seat, safe(p.name), members.has(p.name) ? '是' : '', safe(p.role), CAMP[p.camp] || '', p.alive ? '存活' : '出局', p.win === null ? '' : p.win ? 1 : 0, p.speech || 0, p.votes || 0, p.votesOnWolf || 0
  ]));
  // 工具箱會多送整份復盤文字（身分、每晚行動、票型）
  if (g.report) append(book.getSheetByName('復盤'), [[g.id, when, safe(g.board), safe(g.host), safe(String(g.report).slice(0, 49000))]]);
}

function removeGame(book, id) {
  ['對局', '玩家紀錄', '復盤'].forEach((name) => {
    const sheet = book.getSheetByName(name);
    const last = sheet.getLastRow();
    if (last < 2) return;
    const ids = sheet.getRange(2, 1, last - 1, 1).getValues();
    for (let i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === String(id)) sheet.deleteRow(i + 2);
  });
}

// 給主控端統計用：讀回最近 1000 場
function history(book) {
  const read = (name) => {
    const sheet = book.getSheetByName(name);
    const last = sheet.getLastRow();
    return last < 2 ? [] : sheet.getRange(2, 1, last - 1, TABS[name].length).getValues();
  };
  const key = (map, v) => Object.keys(map).find((k) => map[k] === v) || null;
  const iso = (v) => { const d = new Date(v); return isNaN(d) ? null : d.toISOString(); };
  const byId = {};
  const games = read('對局').slice(-1000).filter((r) => r[0] && iso(r[1])).map((r) => {
    const g = { id: String(r[0]), at: iso(r[1]), board: String(r[2]), seats: Number(r[3]), dual: String(r[4]).includes('雙身分'), days: Number(r[5]) || 0, winner: key(WINNER, r[6]), reason: String(r[7] || ''), label: String(r[8] || ''), host: String(r[9] || ''), minutes: Number(r[10]) || null, players: [] };
    byId[g.id] = g;
    return g;
  });
  read('玩家紀錄').forEach((r) => {
    const g = byId[String(r[0])];
    if (g) g.players.push({ seat: Number(r[3]), name: String(r[4]), role: String(r[6]), camp: key(CAMP, r[7]), alive: r[8] === '存活', win: r[9] === '' ? null : Number(r[9]) === 1, speech: Number(r[10]) || 0, votes: Number(r[11]) || 0, votesOnWolf: Number(r[12]) || 0 });
  });
  return games;
}

function roster(book) {
  const sheet = book.getSheetByName('名冊');
  const last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, 1).getValues().map((r) => String(r[0]).trim()).filter(Boolean);
}

function append(sheet, rows) {
  if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

// 避免暱稱或編號開頭是 = + - @ 時被當成公式
function safe(v) {
  const s = String(v == null ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
