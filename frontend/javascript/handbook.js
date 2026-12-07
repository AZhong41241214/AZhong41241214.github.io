/* ==========================================================
   handbook.js:知識小寶典的功能
     1. 自動產生左側目錄(依照每個章節的 data-level 分組)
     2. 為每個程式碼區塊上色,並加上「複製」與「試試看」按鈕
     3. 捲動時,目錄標示目前閱讀的章節
     4. 手機上預設收合目錄;點選章節後自動收起
   ========================================================== */

const $ = (id) => document.getElementById(id);
const chaps = [...document.querySelectorAll('.chap')];


/* ---------- 1. 目錄與章節等級標籤 ---------- */
(function buildToc() {
  const groups = {};                                   // { 初階: [章節…], 中階: […] }
  chaps.forEach((c) => {
    const lv = c.dataset.level;
    (groups[lv] = groups[lv] || []).push(c);
    // 在章節標題前面加上等級小標籤
    const tag = document.createElement('span');
    tag.className = 'lv';
    tag.dataset.lv = lv;
    tag.textContent = lv;
    c.querySelector('h3').prepend(tag);
  });

  const toc = $('toc');
  ['初階', '中階', '進階', '工具'].forEach((lv) => {
    if (!groups[lv]) return;
    const h = document.createElement('h4');
    h.textContent = lv === '工具' ? '工具與指令' : lv;
    toc.appendChild(h);
    groups[lv].forEach((c) => {
      const a = document.createElement('a');
      a.href = '#' + c.id;
      a.textContent = c.querySelector('h3').lastChild.textContent;   // 章節標題(不含等級標籤)
      toc.appendChild(a);
    });
  });
})();


/* ---------- 2. 程式碼上色 + 複製 / 試試看按鈕 ---------- */
// Python 上色規則:依序比對 三引號字串 / 註解 / 字串 / 關鍵字 / 內建函式 / 數字
const PY_RE = new RegExp([
  '("""[\\s\\S]*?"""|\'\'\'[\\s\\S]*?\'\'\')',                                // 1 三引號字串
  '(#.*$)',                                                                  // 2 註解
  '("(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\')',                  // 3 字串
  '\\b(and|as|assert|async|await|break|case|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|match|nonlocal|not|or|pass|raise|return|try|while|with|yield|None|True|False)\\b', // 4 關鍵字
  '\\b(print|input|len|range|int|str|float|bool|list|dict|set|tuple|type|sum|min|max|sorted|enumerate|zip|map|filter|open|abs|round|super)(?=\\()', // 5 內建函式
  '\\b(\\d+(?:\\.\\d+)?)\\b',                                                // 6 數字
].join('|'), 'gm');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// 複製文字(優先用新的 clipboard API,失敗時用舊方法)
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    const t = document.createElement('textarea');
    t.value = text; document.body.appendChild(t); t.select();
    const ok = document.execCommand('copy'); t.remove(); return ok;
  }
}

document.querySelectorAll('pre.code').forEach((pre) => {
  const lang = pre.dataset.lang;
  const code = pre.textContent.replace(/\n$/, '');       // 原始程式碼(給複製與執行用)
  const box = document.createElement('div');
  box.className = 'cb';

  // 工具列:左邊語言名稱,右邊按鈕
  const bar = document.createElement('div');
  bar.className = 'cb-bar';
  bar.innerHTML = `<span>${lang === 'sh' ? '終端機' : 'Python'}</span><div class="cb-btns"></div>`;
  const btns = bar.querySelector('.cb-btns');

  const copy = document.createElement('button');
  copy.type = 'button'; copy.className = 'cb-btn'; copy.textContent = '複製';
  copy.addEventListener('click', async () => {
    copy.textContent = (await copyText(code)) ? '已複製 ✓' : '複製失敗';
    setTimeout(() => (copy.textContent = '複製'), 1400);
  });
  btns.appendChild(copy);

  // 有 data-run 的才能在編譯器執行:把程式碼暫存起來,再開啟編譯器頁面
  if (pre.hasAttribute('data-run')) {
    const run = document.createElement('button');
    run.type = 'button'; run.className = 'cb-btn run'; run.textContent = '▶ 試試看';
    run.addEventListener('click', () => {
      try { sessionStorage.setItem('compilerLoad', JSON.stringify({ lang: 'py', code })); } catch (e) {}
      location.href = 'compiler.html';
    });
    btns.appendChild(run);
  }

  pre.innerHTML = '';
  const codeEl = document.createElement('code');
  codeEl.innerHTML = highlightCode(code, lang);
  pre.appendChild(codeEl);
  pre.replaceWith(box);
  box.append(bar, pre);
  pre.className = '';
});

// 上色:逐段處理,未被標色的文字一律先跳脫(避免 < > & 被當成 HTML)
// 終端機(sh):只標示 # 註解;Python:用上面的規則比對
function highlightCode(code, lang) {
  if (lang === 'sh') return esc(code).replace(/(#.*)$/gm, '<span class="t-c">$1</span>');
  let out = '', last = 0, m;
  PY_RE.lastIndex = 0;
  while ((m = PY_RE.exec(code)) !== null) {
    if (m[0] === '') { PY_RE.lastIndex++; continue; }
    out += esc(code.slice(last, m.index));
    const cls = m[1] || m[3] ? 't-s' : m[2] ? 't-c' : m[4] ? 't-k' : m[5] ? 't-f' : 't-n';
    out += `<span class="${cls}">${esc(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  return out + esc(code.slice(last));
}


/* ---------- 3. 捲動時標示目前章節 ---------- */
(function trackActive() {
  const links = [...document.querySelectorAll('#toc a')];
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) links.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
    });
  }, { rootMargin: '-15% 0px -75% 0px' });
  chaps.forEach((c) => io.observe(c));
})();


/* ---------- 4. 手機:預設收合目錄,點選章節後收起 ---------- */
(function mobileToc() {
  const details = document.querySelector('.toc');
  const mq = matchMedia('(max-width: 820px)');
  if (mq.matches) details.open = false;                 // 手機預設收合
  $('toc').addEventListener('click', (e) => {
    if (e.target.tagName === 'A' && mq.matches) details.open = false;
  });
})();

$('year').textContent = new Date().getFullYear();
