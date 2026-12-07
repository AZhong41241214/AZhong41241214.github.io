/* ==========================================================
   js-worker.js:執行 JavaScript 的背景執行緒(Worker)
   由 compiler.js 建立。在背景執行,所以無限迴圈不會讓網頁當機,
   而且看不到網頁內容(沒有 DOM),比較安全。
   通訊方式:用 postMessage 傳 {type, text} 給主頁面
     type:out 一般輸出 / err 錯誤 / input 要使用者輸入 / done 執行結束
   ========================================================== */

const send = (type, text) => postMessage({ type, text });
let STDIN_URL = null;
// 等使用者輸入:先通知主頁面顯示輸入框,再對 __stdin__ 發同步請求卡住,直到答案回來
function readInput(msg) {
  if (!STDIN_URL) throw new Error('此環境不支援 input()(請用 http:// 或 https:// 開啟網頁)');
  send('input', String(msg === undefined ? '' : msg));
  const x = new XMLHttpRequest();
  x.open('GET', STDIN_URL + '?t=' + Date.now(), false);
  x.send();
  return x.responseText;
}
globalThis.input = readInput;
const fmt = (args) => args.map((v) => {
  if (typeof v === 'object' && v !== null) { try { return JSON.stringify(v); } catch (e) { return String(v); } }
  return String(v);
}).join(' ');
console.log = (...a) => send('out', fmt(a));
console.info = console.log;
console.warn = (...a) => send('err', fmt(a));
console.error = (...a) => send('err', fmt(a));
onmessage = (e) => {
  STDIN_URL = e.data.stdinUrl;
  try { (0, eval)(e.data.code); } catch (x) { send('err', String(x)); }
  send('done', '');
};
