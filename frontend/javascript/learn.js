/* ==========================================================
   learn.js:程式語言學習小天地的互動功能
   流程:點語言卡片 → 顯示教學與範例 → 一題一題做小測驗
   ========================================================== */

/* ---------- 1. 學習內容資料 ----------
   想新增語言或題目,只要照格式複製一份修改即可:
   name 語言名稱、color 代表色、title/text/code 教學內容、
   quiz 題目(q 題目、opts 選項、ans 正確選項的編號從 0 開始、why 解說) */
const LANGS = {
  html: {
    name: 'HTML', color: 'var(--html)',
    title: '用標籤搭出網頁骨架',
    text: 'HTML 用「標籤」告訴瀏覽器每一段內容是什麼,例如標題、段落、連結。',
    code: '<h1>你好,世界</h1>\n<p>這是我的第一個網頁。</p>\n<a href="https://github.com">前往 GitHub</a>',
    quiz: [
      { q: '哪個標籤用來放最大的標題?', opts: ['<h1>', '<p>', '<a>'], ans: 0, why: '<h1> 是第一層(最大)標題,<p> 是段落,<a> 是連結。' },
      { q: '要做出可以點擊的連結,該用哪個標籤?', opts: ['<img>', '<a>', '<ul>'], ans: 1, why: '<a> 搭配 href 屬性,就能指定連結要前往的網址。' }
    ]
  },
  css: {
    name: 'CSS', color: 'var(--css)',
    title: '讓網頁變好看',
    text: 'CSS 負責外觀:顏色、字體大小、間距、版面排列都由它決定。',
    code: 'h1 {\n  color: royalblue;\n  font-size: 40px;\n}',
    quiz: [
      { q: '想改變文字顏色,要用哪個屬性?', opts: ['color', 'size', 'paint'], ans: 0, why: 'color 控制文字顏色;background 才是背景色。' },
      { q: '讓元素「橫向排列」最常用哪個設定?', opts: ['display: flex', 'font: bold', 'margin: auto'], ans: 0, why: 'display: flex 會啟用彈性排版,子元素預設橫向排列。' }
    ]
  },
  js: {
    name: 'JavaScript', color: 'var(--js)',
    title: '讓網頁動起來',
    text: 'JavaScript 能回應使用者的操作,例如按下按鈕後改變畫面上的內容。',
    code: "const btn = document.querySelector('button');\nbtn.addEventListener('click', () => {\n  alert('你按到我了!');\n});",
    quiz: [
      { q: '宣告「不會被重新指定」的變數,用哪個關鍵字?', opts: ['var', 'const', 'print'], ans: 1, why: 'const 宣告的變數不能重新指定值,適合固定不變的資料。' },
      { q: '要在按下按鈕時執行程式,該監聽哪個事件?', opts: ['click', 'color', 'load'], ans: 0, why: 'click 代表「被點擊」,用 addEventListener 來監聽。' }
    ]
  },
  py: {
    name: 'Python', color: 'var(--py)',
    title: '簡潔好讀的程式語言',
    text: 'Python 語法簡單,常用在資料分析、自動化與後端開發。',
    code: 'name = "AZhong"\nfor i in range(3):\n    print("你好,", name)',
    quiz: [
      { q: '在 Python 中,要把文字顯示出來用哪個函式?', opts: ['echo()', 'print()', 'show()'], ans: 1, why: 'print() 會把內容輸出到畫面上。' },
      { q: 'Python 用什麼來表示「程式碼區塊」?', opts: ['大括號 { }', '分號 ;', '縮排(空格)'], ans: 2, why: 'Python 靠縮排區分區塊,所以縮排一定要對齊。' }
    ]
  }
};


/* ---------- 2. 取得頁面元素 ---------- */
const $ = (id) => document.getElementById(id);
const cards = document.querySelectorAll('.card');
const lesson = document.querySelector('.lesson');

let cur = null;      // 目前選中的語言代號(html / css / js / py)
let qi = 0;          // 目前是第幾題
let score = 0;       // 目前答對題數


/* ---------- 3. 切換語言:更新卡片、教學內容、並從第一題開始 ---------- */
function selectLang(key) {
  cur = key; qi = 0; score = 0;
  const L = LANGS[key];

  // 卡片:只讓選中的那張亮起來
  cards.forEach((c) => c.classList.toggle('on', c.dataset.lang === key));

  // 把代表色設給學習區,標籤、邊框、按鈕都會跟著變色
  lesson.style.setProperty('--c', L.color);

  // 填入教學內容(用 textContent 是安全寫法,不會被當成 HTML 執行)
  $('lang-tag').textContent = L.name;
  $('lesson-title').textContent = L.title;
  $('lesson-text').textContent = L.text;
  $('lesson-code').textContent = L.code;

  showQuestion();
}


/* ---------- 4. 顯示目前這一題 ---------- */
function showQuestion() {
  const quiz = LANGS[cur].quiz;
  const item = quiz[qi];

  $('progress').textContent = `第 ${qi + 1} / ${quiz.length} 題`;
  $('question').textContent = item.q;
  $('feedback').textContent = '';
  $('next').hidden = true;

  // 產生選項按鈕
  const box = $('options');
  box.innerHTML = '';
  item.opts.forEach((text, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'opt';
    b.textContent = text;
    b.addEventListener('click', () => answer(i, b));
    box.appendChild(b);
  });
}


/* ---------- 5. 作答:判斷對錯、標示顏色、顯示解說 ---------- */
function answer(i, btn) {
  const quiz = LANGS[cur].quiz;
  const item = quiz[qi];
  const buttons = $('options').querySelectorAll('.opt');

  buttons.forEach((b) => (b.disabled = true));         // 作答後不能再改
  buttons[item.ans].classList.add('right');            // 正確答案標綠色

  if (i === item.ans) {
    score++;
    $('feedback').textContent = '答對了!' + item.why;
  } else {
    btn.classList.add('wrong');                        // 選錯的標橘色
    $('feedback').textContent = '再想想看。' + item.why;
  }

  // 還有下一題就顯示「下一題」,最後一題則顯示總成績與重做按鈕
  const last = qi === quiz.length - 1;
  $('next').textContent = last ? '再做一次' : '下一題';
  $('next').hidden = false;
  if (last) $('progress').textContent = `完成!答對 ${score} / ${quiz.length} 題`;
}


/* ---------- 6. 按下「下一題 / 再做一次」 ---------- */
$('next').addEventListener('click', () => {
  const last = qi === LANGS[cur].quiz.length - 1;
  if (last) { qi = 0; score = 0; } else { qi++; }
  showQuestion();
});


/* ---------- 7. 點語言卡片時切換語言,並捲動到學習區 ---------- */
cards.forEach((c) =>
  c.addEventListener('click', () => {
    selectLang(c.dataset.lang);
    $('lesson').scrollIntoView({ behavior: 'smooth' });
  })
);


/* ---------- 8. 初始化:預設顯示 HTML,頁尾年份更新成今年 ---------- */
selectLang('html');
$('year').textContent = new Date().getFullYear();
