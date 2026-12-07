/* ==========================================================
   compiler-sw.js:讓編譯器可以「等使用者輸入」的小幫手(Service Worker)
   為什麼需要它?
     Python 的 input() 會「停下來等答案」,但在背景執行緒(Worker)裡,
     沒辦法直接等主頁面的輸入。做法是:Worker 對一個特殊網址 __stdin__
     發出「同步請求」並卡住,這個檔案先把請求按住不回應,
     等使用者在畫面上輸入完,主頁面通知這裡,才把答案回給 Worker。
   ========================================================== */

/* 位置說明:這個檔案放在 javascript 資料夾,管轄範圍是這個資料夾底下的檔案;
   js-worker.js、py-worker.js 也放在同一個資料夾,所以管得到(瀏覽器規定:不能管上層或其他資料夾)。 */

let pending = null;     // 正在等答案的請求(用來回應的函式)
let queue = [];         // 答案比請求先到時,先排隊存起來

// 安裝後立刻啟用,並接管目前已開啟的頁面
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// 接收主頁面傳來的訊息
self.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.type === 'stdin') {                        // 使用者輸入了一行答案
    if (pending) { pending(d.text); pending = null; }
    else queue.push(d.text);
  } else if (d.type === 'reset') {                 // 每次重新執行前清空,避免殘留舊資料
    if (pending) { pending(''); pending = null; }
    queue = [];
  }
});

// 攔截對 __stdin__ 的請求:有答案就立刻回,沒有就按住等待
self.addEventListener('fetch', (e) => {
  if (!new URL(e.request.url).pathname.endsWith('/__stdin__')) return;   // 其他請求不處理
  e.respondWith(new Promise((resolve) => {
    const reply = (t) => resolve(new Response(t, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
    }));
    if (queue.length) reply(queue.shift());
    else pending = reply;
  }));
});
