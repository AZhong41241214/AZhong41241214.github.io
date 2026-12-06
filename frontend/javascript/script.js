// 主題切換(記住選擇)
(function(){
  const root=document.documentElement, btn=document.getElementById('theme');
  const dark=()=>root.dataset.theme==='dark'||(!root.dataset.theme&&matchMedia('(prefers-color-scheme:dark)').matches);
  try{const s=localStorage.getItem('theme');if(s)root.dataset.theme=s}catch(e){}
  const label=()=>btn.textContent=dark()?'淺色':'深色';
  label();
  btn.addEventListener('click',()=>{
    const next=dark()?'light':'dark';
    root.dataset.theme=next;
    try{localStorage.setItem('theme',next)}catch(e){}
    label();
  });
})();

// 台灣時間(右上角)
(function(){
  const el=document.getElementById('clock');
  const fmt=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hour12:false});
  const tick=()=>el.textContent='台灣 '+fmt.format(new Date());
  tick();setInterval(tick,30000);
})();

// 作品篩選
(function(){
  const btns=document.querySelectorAll('.tabs button'), items=document.querySelectorAll('.proj li');
  btns.forEach(b=>b.addEventListener('click',()=>{
    btns.forEach(x=>x.setAttribute('aria-pressed',x===b));
    items.forEach(li=>li.hidden=!(b.dataset.f==='all'||li.dataset.c===b.dataset.f));
  }));
})();

// 導覽列目前位置
(function(){
  const links=[...document.querySelectorAll('nav a')];
  const io=new IntersectionObserver(es=>es.forEach(e=>{
    if(e.isIntersecting)links.forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+e.target.id));
  }),{rootMargin:'-30% 0px -60% 0px'});
  document.querySelectorAll('main section[id]').forEach(s=>io.observe(s));
  document.getElementById('year').textContent=new Date().getFullYear();
})();
