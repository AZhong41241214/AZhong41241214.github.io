/* ==========================================================
   compiler.js:線上編譯器的功能
   整體架構(由下往上看):
     1. 範例與說明資料      → 每個語言的起始程式碼
     2. Worker              → JavaScript / Python 在背景執行緒跑(程式碼在 js-worker.js / py-worker.js)
     3. RUNNERS(執行器)  → 每個語言一個執行器,統一介面,之後要加新語言只要加一個
     4. 畫面控制            → 選語言、行號、Tab 鍵、快捷鍵、顯示輸出
   ========================================================== */


/* ---------- 1. 範例程式與說明 ---------- */
const EXAMPLES = {
  html:
`<h1>你好,AZhong!</h1>
<button id="btn">點我</button>
<p id="msg"></p>

<style>
  body { font-family: sans-serif; padding: 16px; }
  button { padding: 6px 16px; }
</style>

<script>
  document.getElementById('btn').onclick = () => {
    document.getElementById('msg').textContent = '你按到我了!';
  };
<\/script>`,
  js:
`// JavaScript 範例:用迴圈算 1 到 5 的平方
for (let i = 1; i <= 5; i++) {
  console.log(i + ' 的平方是 ' + i * i);
}`,
  py:
`# Python 範例:用迴圈算 1 到 5 的平方
for i in range(1, 6):
    print(i, "的平方是", i * i)`
};

const HINTS = {
  html: 'HTML 會在右邊的預覽區顯示,可以同時寫 <style> 與 <script>(CSS 與網頁互動都能在這裡練習)。',
  js: 'JavaScript 在獨立的背景執行緒執行,輸出請用 console.log();可用 input("提示") 讓使用者輸入;執行超過 5 秒會自動停止(等待輸入的時間不算)。',
  py: 'Python 在瀏覽器內執行(Pyodide),第一次執行需要下載環境;支援 input(),執行到時輸出區會出現輸入框,輸入後按 Enter。'
};
const TITLES = { html: '預覽', js: '輸出', py: '輸出' };

const RUN_LIMIT = 5000;      // 程式最多執行 5 秒(防止無限迴圈)
const LOAD_LIMIT = 60000;    // Python 環境第一次載入最多等 60 秒
const MAX_LINES = 1000;      // 輸出最多顯示 1000 行,超過會自動停止(防止印不完的迴圈撐爆頁面)


/* ---------- 2. Worker(背景執行緒)----------
   JavaScript 與 Python 都在背景執行緒跑,程式碼分別放在:
     js-worker.js  → 執行 JavaScript
     py-worker.js  → 執行 Python(Pyodide)
   好處:主頁面可以隨時把 Worker「終止」,所以無限迴圈不會讓網頁當機。
   這兩個檔案和 compiler-sw.js 都放在 javascript 資料夾,
   這樣 compiler-sw.js 才管得到它們(瀏覽器規定:只能管自己所在資料夾底下的 Worker)。 */
const JS_WORKER_URL = '../javascript/js-worker.js';    // 路徑是相對於 compiler.html
const PY_WORKER_URL = '../javascript/py-worker.js';


/* ---------- 3. RUNNERS:每個語言的執行器 ----------
   統一介面:run(code, io)
     io.out(text)     顯示一般輸出
     io.err(text)     顯示錯誤
     io.status(text)  更新狀態列
     io.preview(html) 顯示 HTML 預覽
   新增語言時:加一個 RUNNERS 項目 + EXAMPLES / HINTS / TITLES + 在 HTML 加按鈕即可 */

// 共用:把程式交給 Worker 執行,處理「逾時自動停止」「等待輸入」「手動停止」
let active = null;           // 目前正在執行的工作(停止按鈕會用到)

function runInWorker(worker, code, io, { first, limit, onReady }) {
  return new Promise((resolve) => {
    let timer;
    const finish = (r) => { clearTimeout(timer); active = null; resolve(r); };
    const arm = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        worker.terminate();
        io.err(`執行超過 ${ms / 1000} 秒,已自動停止(可能是無限迴圈)。`);
        finish('timeout');
      }, ms);
    };
    // 手動停止:終止 Worker、取消正在等的輸入框
    active = { stop: (msg) => { worker.terminate(); cancelInput(); if (msg) io.err(msg); finish('stopped'); } };
    arm(first);
    worker.onmessage = async (e) => {
      const { type, text } = e.data;
      if (type === 'out') io.out(text);
      else if (type === 'err') io.err(text);
      else if (type === 'status') io.status(text);
      else if (type === 'ready') { onReady && onReady(); arm(limit); }   // 環境載入完才開始計算執行時間
      else if (type === 'input') {
        clearTimeout(timer);                        // 等使用者輸入時,暫停計時
        const v = await io.input(text);             // 在輸出區顯示輸入框,等使用者按 Enter
        if (active) { sendStdin(v); arm(limit); }   // 把答案交給 Worker,繼續計時
      }
      else if (type === 'done') finish('done');
    };
    worker.onerror = (e) => { io.err(e.message || '發生未知錯誤'); finish('done'); };
    worker.postMessage({ code, stdinUrl });
  });
}

let pyWorker = null;         // Python 的 Worker 會一直保留,第二次執行就不用重新載入
let pyReady = false;

const RUNNERS = {
  // HTML:直接放進沙盒 iframe 顯示(sandbox 限制它不能影響外面的網頁)
  html: {
    view: 'preview',
    async run(code, io) { io.preview(code); },
  },

  // JavaScript:每次執行都開一個新的 Worker,跑完或逾時就丟掉
  js: {
    view: 'console',
    async run(code, io) {
      const w = new Worker(JS_WORKER_URL);
      await runInWorker(w, code, io, { first: RUN_LIMIT, limit: RUN_LIMIT });
      w.terminate();
    },
  },

  // Python:重複使用同一個 Worker;逾時被終止後,下次執行會重新建立
  py: {
    view: 'console',
    async run(code, io) {
      if (!pyWorker) { pyWorker = new Worker(PY_WORKER_URL); pyReady = false; }
      const r = await runInWorker(pyWorker, code, io, {
        first: pyReady ? RUN_LIMIT : LOAD_LIMIT,
        limit: RUN_LIMIT,
        onReady: () => (pyReady = true),
      });
      if (r !== 'done') pyWorker = null;     // 逾時或手動停止後,Worker 已被終止,下次重新建立
    },
  },
};


/* ---------- 4. 畫面控制 ---------- */
const $ = (id) => document.getElementById(id);
const code = $('code'), gutter = $('gutter'), consoleEl = $('console'), preview = $('preview');
const runBtn = $('run');
let lang = null;             // 目前語言(初始化時由 setLang 設定)
const drafts = {};           // 切換語言時,保留各語言目前寫到的內容

// 更新行號欄(有幾行就顯示 1 ~ 幾)
function updateGutter() {
  const n = code.value.split('\n').length;
  gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
  gutter.scrollTop = code.scrollTop;
}
code.addEventListener('input', updateGutter);
code.addEventListener('scroll', () => (gutter.scrollTop = code.scrollTop));   // 行號跟著捲動

// Tab 鍵:插入空白,而不是跳到下一個欄位;Ctrl / Cmd + Enter:執行
code.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    e.preventDefault();
    const pad = lang === 'py' ? '    ' : '  ';
    const s = code.selectionStart;
    code.setRangeText(pad, s, code.selectionEnd, 'end');
    updateGutter();
  } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    run();
  }
});

// ----- 輸入功能:註冊 Service Worker,讓 Worker 能「等」使用者輸入 -----
let stdinUrl = null;         // 特殊網址 __stdin__;不支援時為 null(此時 input() 會顯示錯誤)
let swReg = null;            // Service Worker 的註冊資訊
const sendSW = (msg) => swReg && swReg.active && swReg.active.postMessage(msg);
const sendStdin = (text) => sendSW({ type: 'stdin', text });

async function setupInput() {
  // file:// 開啟的網頁不能用 Service Worker,需要 http(s)(例如 python app.py 或 GitHub Pages)
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  try {
    swReg = await navigator.serviceWorker.register('../javascript/compiler-sw.js');
    if (!swReg.active) {                          // 第一次造訪:等它安裝並啟用(最多等 3 秒)
      const w = swReg.installing || swReg.waiting;
      await new Promise((res) => {
        if (w) w.addEventListener('statechange', () => { if (w.state === 'activated') res(); });
        setTimeout(res, 3000);
      });
    }
    // __stdin__ 網址必須在 compiler-sw.js 管得到的資料夾(javascript)底下
    if (swReg.active) stdinUrl = new URL('../javascript/__stdin__', location.href).href;
  } catch (e) { /* 失敗就維持 null,不影響其他功能 */ }
}
const inputReady = setupInput();

// 在輸出區顯示「輸入標籤 + 提示文字 + 輸入框」,使用者按 Enter 後回傳輸入的內容
// 輸入完成後,這一行會變成「輸入標籤 + 提示文字 + 你輸入的答案(綠色粗體)」,
// 和程式本身的輸出用不同樣式區隔開來
let cancelInput = () => {};
const mk = (tag, cls, text) => {                // 建立小元素的小工具
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};
function askInput(promptText) {
  return new Promise((resolve) => {
    const row = mk('div', 'ln inrow');
    const field = mk('input', 'stdin');
    field.type = 'text';
    field.setAttribute('aria-label', '請輸入資料後按 Enter');
    field.placeholder = '輸入後按 Enter';
    row.append(mk('span', 'in-tag', '輸入'));
    if (promptText) row.append(mk('span', 'in-prompt', promptText));
    row.append(field);
    consoleEl.appendChild(row);
    consoleEl.scrollTop = consoleEl.scrollHeight;
    field.focus();
    const done = (v, keep) => {
      cancelInput = () => {};
      if (!keep) { row.remove(); resolve(v); return; }      // 被停止:直接移除輸入框
      field.replaceWith(mk('span', 'in-ans', v === '' ? '(空白)' : v));   // 輸入框換成純文字答案
      consoleEl.scrollTop = consoleEl.scrollHeight;
      resolve(v);
    };
    field.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(field.value, true); });
    cancelInput = () => done('', false);
  });
}

// ----- 輸出相關小工具 -----
let lineCount = 0;
function addLine(text, cls) {
  if (lineCount > MAX_LINES) return;
  lineCount++;
  const d = document.createElement('div');
  d.className = 'ln ' + (cls || '');
  if (lineCount > MAX_LINES) {          // 超過上限:顯示提示並停止執行
    d.className = 'ln sys';
    d.textContent = `輸出超過 ${MAX_LINES} 行,已自動停止。`;
    consoleEl.appendChild(d);
    active && active.stop();
    return;
  }
  d.textContent = text.length > 5000 ? text.slice(0, 5000) + '…(單行過長已截斷)' : text;   // 用 textContent,不會被當成 HTML 執行
  consoleEl.appendChild(d);
  consoleEl.scrollTop = consoleEl.scrollHeight;
}
const setStatus = (t) => ($('status').textContent = t);
function clearOutput() { consoleEl.innerHTML = ''; preview.srcdoc = ''; lineCount = 0; }

// 切換語言:先存目前內容,再換成該語言的草稿(沒有草稿就放範例)
function setLang(next) {
  if (lang) drafts[lang] = code.value;     // 第一次進來(lang 還是 null)不用存
  lang = next;
  document.querySelectorAll('.lg').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === next));
  code.value = drafts[next] ?? EXAMPLES[next];
  const isPreview = RUNNERS[next].view === 'preview';     // HTML 顯示預覽,其他顯示 console
  consoleEl.hidden = isPreview;
  preview.hidden = !isPreview;
  $('out-title').textContent = TITLES[next];
  $('hint').textContent = HINTS[next];
  document.querySelector('.ide').style.setProperty('--c', getComputedStyle(document.querySelector(`.lg[data-lang="${next}"]`)).getPropertyValue('--c'));
  clearOutput();
  setStatus('準備就緒');
  updateGutter();
}

// 執行:交給該語言的執行器,並顯示執行時間
async function run() {
  if (runBtn.disabled) return;
  runBtn.disabled = true;
  $('stop').hidden = RUNNERS[lang].view === 'preview';   // JavaScript / Python 執行時才顯示「停止」
  await inputReady;                                      // 確保輸入功能的準備工作完成
  sendSW({ type: 'reset' });                             // 清掉上一次殘留的輸入資料
  clearOutput();
  setStatus('執行中…');
  const t0 = performance.now();
  const io = {
    out: (t) => addLine(t),
    err: (t) => addLine(t, 'err'),
    status: (t) => setStatus(t),
    preview: (html) => (preview.srcdoc = html),
    input: (p) => askInput(p),
  };
  try { await RUNNERS[lang].run(code.value, io); }
  catch (e) { io.err(String(e)); }
  setStatus(`完成(${((performance.now() - t0) / 1000).toFixed(2)} 秒)`);
  $('stop').hidden = true;
  runBtn.disabled = false;
}

// 按鈕事件
runBtn.addEventListener('click', run);
$('stop').addEventListener('click', () => active && active.stop('已手動停止。'));
$('clear').addEventListener('click', () => { clearOutput(); setStatus('準備就緒'); });
$('example').addEventListener('click', () => { code.value = EXAMPLES[lang]; updateGutter(); });
document.querySelectorAll('.lg').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));

// 初始化:預設 JavaScript,頁尾年份更新成今年
setLang('js');

// 從「知識小寶典」按「試試看」過來時,自動切換語言並放入範例程式碼
try {
  const sent = sessionStorage.getItem('compilerLoad');
  if (sent) {
    sessionStorage.removeItem('compilerLoad');            // 用過就清掉,重新整理不會重複載入
    const { lang: l, code: c } = JSON.parse(sent);
    if (RUNNERS[l]) { setLang(l); code.value = c; updateGutter(); }
  }
} catch (e) {}

$('year').textContent = new Date().getFullYear();
