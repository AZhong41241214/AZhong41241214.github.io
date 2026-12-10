/* ==========================================================
   script.js:網站的互動功能
   共有三個功能,每個都包在 (function(){ ... })(); 裡,
   這樣變數不會互相干擾,各自獨立運作。
   ========================================================== */


/* ---------- 功能 1:深色 / 淺色模式切換 ----------
   作用:按下右上角按鈕,在深色與淺色之間切換,
        並用 localStorage 記住選擇,下次打開網站還是同一個模式。 */
(function () {
  const root = document.documentElement;          // 取得 <html> 元素(用來設定 data-theme)
  const btn = document.getElementById('theme');   // 取得右上角的切換按鈕

  // 判斷目前是不是深色:
  // 有手動選擇就照選擇;沒有的話,就看使用者的系統是不是深色模式
  const dark = () =>
    root.dataset.theme === 'dark' ||
    (!root.dataset.theme && matchMedia('(prefers-color-scheme:dark)').matches);

  // 讀取上次儲存的選擇(用 try 包起來,避免瀏覽器不允許儲存時出錯)
  try {
    const saved = localStorage.getItem('theme');
    if (saved) root.dataset.theme = saved;
  } catch (e) {}

  // 更新按鈕文字:目前是深色就顯示「淺色」,反之顯示「深色」
  const label = () => (btn.textContent = dark() ? '淺色' : '深色');
  label();

  // 按下按鈕時:切換模式、儲存選擇、更新按鈕文字
  btn.addEventListener('click', () => {
    const next = dark() ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch (e) {}
    label();
  });
})();


/* ---------- 功能 2:台灣時間(右上角) ----------
   作用:在右上角顯示台灣現在的時間,每 30 秒更新一次。
        指定 Asia/Taipei 時區,所以不管訪客在哪個國家,看到的都是台灣時間。 */
(function () {
  const el = document.getElementById('clock');    // 取得顯示時間的位置

  // 設定時間格式:24 小時制,只顯示「時:分」
  const fmt = new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  // 把現在時間寫到畫面上
  const tick = () => (el.textContent = '台灣 ' + fmt.format(new Date()));

  tick();                       // 先顯示一次,避免畫面一開始是空的
  setInterval(tick, 30000);     // 之後每 30000 毫秒(30 秒)更新一次
})();


/* ---------- 功能 3:導覽列標示目前位置 + 頁尾年份 ----------
   作用:往下捲動時,自動讓導覽列中「目前所在區塊」的選項亮起來(藍色底線)。
        另外把頁尾的年份自動更新成今年。 */
(function () {
  const links = [...document.querySelectorAll('nav a')];   // 取得所有導覽列連結

  // IntersectionObserver:偵測區塊是否進入畫面中央
  // rootMargin 縮小偵測範圍,只有區塊到達畫面中間偏上才算「目前所在」
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting) {
          // 區塊進入畫面時,只讓對應的連結加上 on 樣式,其他的移除
          links.forEach((a) =>
            a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)
          );
        }
      }),
    { rootMargin: '-30% 0px -60% 0px' }
  );

  // 讓每個有 id 的區塊都被偵測
  document.querySelectorAll('main section[id]').forEach((s) => io.observe(s));

  // 頁尾年份自動更新成今年
  document.getElementById('year').textContent = new Date().getFullYear();
})();


/* ---------- 功能 4:瀏覽人數(GoatCounter) ----------
   作用:記錄這次瀏覽,並把累計的瀏覽人數顯示在時間旁邊。
   GitHub Pages 是靜態網站、沒有後端,所以用免費的 GoatCounter 服務幫忙計數
   (不使用 Cookie,不追蹤個人身分)。

   使用前要做的事(只需一次):
     1. 到 https://www.goatcounter.com 註冊,取得代號(例如 azhong)
     2. 登入後到 Settings,勾選 "Allow adding visitor counts on your website" 並儲存
     3. 把下面的 GOATCOUNTER_CODE 改成你的代號
   代號留空時,這個功能不會執行,瀏覽人數也不會顯示。 */
(function () {
  const GOATCOUNTER_CODE = 'azhong';                  // ← 你的 GoatCounter 代號(網址 azhong.goatcounter.com 前面那段)
  const box = document.getElementById('views');       // 時間旁邊的瀏覽人數膠囊
  if (!GOATCOUNTER_CODE) return;

  // 載入 GoatCounter 的統計程式,它會記錄「這一次瀏覽」
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = `https://${GOATCOUNTER_CODE}.goatcounter.com/count`;
  document.head.appendChild(s);

  // 找不到膠囊(例如 index.html 還是舊版)時,只記錄瀏覽,不顯示人數
  if (!box) return;

  // 稍等一下(讓這次瀏覽先被記錄),再讀取累計人數並顯示;失敗就維持隱藏
  setTimeout(() => {
    fetch(`https://${GOATCOUNTER_CODE}.goatcounter.com/counter/TOTAL.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        document.getElementById('views-n').textContent = d.count;
        box.hidden = false;
      })
      .catch(() => {});
  }, 1500);
})();
