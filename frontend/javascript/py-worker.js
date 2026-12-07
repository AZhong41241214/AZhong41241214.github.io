/* ==========================================================
   py-worker.js:執行 Python 的背景執行緒(Worker)
   由 compiler.js 建立。使用 Pyodide(把 Python 編譯成瀏覽器能跑的版本)。
   第一次執行會先下載 Pyodide,之後同一個 Worker 會重複使用,不用重新載入。
   通訊方式:用 postMessage 傳 {type, text} 給主頁面
     type:out 輸出 / err 錯誤 / status 狀態 / ready 環境就緒 / input 要使用者輸入 / done 結束
   ========================================================== */

const send = (type, text) => postMessage({ type, text });
const BASE = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';
let py = null;
let STDIN_URL = null;
function readInput(msg) {
  if (!STDIN_URL) throw new Error('此環境不支援 input()(請用 http:// 或 https:// 開啟網頁)');
  send('input', String(msg));
  const x = new XMLHttpRequest();
  x.open('GET', STDIN_URL + '?t=' + Date.now(), false);
  x.send();
  return x.responseText;
}
async function init() {
  importScripts(BASE + 'pyodide.js');
  py = await loadPyodide({ indexURL: BASE });
  py.setStdout({ batched: (s) => send('out', s) });
  py.setStderr({ batched: (s) => send('err', s) });
  // 把 Python 內建的 input() 換成會「等使用者輸入」的版本
  py.globals.set('_js_input', readInput);
  py.runPython('import builtins\ndef _input(prompt=""):\n    return _js_input(str(prompt))\nbuiltins.input = _input');
  send('ready', '');
}
onmessage = async (e) => {
  STDIN_URL = e.data.stdinUrl;
  if (!py) {
    send('status', '正在載入 Python 環境…(第一次需要數秒)');
    try { await init(); }
    catch (x) { send('err', '無法載入 Python 環境,請確認網路連線後再試一次。'); send('done', ''); return; }
  }
  try { await py.runPythonAsync(e.data.code); }
  catch (x) { send('err', String(x.message || x)); }
  send('done', '');
};
