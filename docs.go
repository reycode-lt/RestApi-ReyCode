package main

const docsHTML = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>ReyCode API — Dokumentasi REST API</title>
<meta name="description" content="Dokumentasi ReyCode API. Download TikTok tanpa watermark, cepat dan mudah untuk developer Indonesia.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>
@font-face{font-family:Bangers;src:url(/bangers.ttf) format('truetype');font-display:swap}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{font-family:'Plus Jakarta Sans',sans-serif;color:#141414;background:#fff8e7;background-image:radial-gradient(#f3d98b 1.6px,transparent 1.7px),radial-gradient(#f6c6d8 1.6px,transparent 1.7px);background-size:22px 22px,26px 26px;background-position:0 0,11px 13px;overflow-x:hidden;padding-bottom:96px}
.wrap{max-width:760px;margin:0 auto;padding:0 16px}
header{position:sticky;top:0;z-index:40;background:rgba(255,248,231,.94);backdrop-filter:blur(6px);border-bottom:3px solid #141414}
.head{display:flex;align-items:center;gap:10px;padding:12px 16px;max-width:760px;margin:0 auto}
.logo{width:46px;height:46px;background:#fff;border:3px solid #141414;border-radius:12px;box-shadow:3px 3px 0 #141414;display:grid;place-items:center;font-family:Bangers,cursive;font-size:24px;letter-spacing:1px}
.logo b{color:#1d9bf0}
.brand{font-size:24px;font-weight:800;letter-spacing:-.5px}
.apibadge{background:#1d9bf0;color:#fff;border:2.5px solid #141414;border-radius:8px;padding:2px 8px;font-weight:800;font-size:13px;box-shadow:2px 2px 0 #141414}
.head .sp{flex:1}
.iconbtn{width:46px;height:46px;border-radius:50%;border:3px solid #141414;background:#fff;box-shadow:3px 3px 0 #141414;font-size:20px;cursor:pointer;display:grid;place-items:center}
.iconbtn.yellow{background:#ffd21f;border-radius:14px}
.hero{position:relative;padding:22px 0 6px}
.pill{display:inline-block;background:#fff;border:2.5px solid #141414;border-radius:999px;padding:5px 14px;font-weight:800;font-size:12px;letter-spacing:1.5px;box-shadow:3px 3px 0 #141414}
.hero-flex{display:flex;align-items:flex-end;gap:6px}
.hero-title{flex:1;min-width:0}
h1{font-family:Bangers,cursive;font-weight:400;line-height:.86;letter-spacing:1px;margin-top:14px}
h1 .l1{display:block;font-size:clamp(52px,13.5vw,96px);color:#141414;text-shadow:4px 4px 0 #ffd21f,8px 8px 0 rgba(20,20,20,.14);transform:rotate(-2deg)}
h1 .l2{display:block;font-size:clamp(52px,13.5vw,96px);color:#fff;-webkit-text-stroke:3px #141414;text-shadow:5px 5px 0 #1d9bf0;transform:rotate(-2deg)}
.mascotbox{width:38%;max-width:230px;position:relative;flex-shrink:0}
.mascotbox img{width:100%;display:block;border:3px solid #141414;border-radius:18px;box-shadow:5px 5px 0 #141414;transform:rotate(2deg)}
.pow{position:absolute;top:-26px;right:-8px;font-family:Bangers,cursive;font-size:34px;color:#1d9bf0;-webkit-text-stroke:1.5px #141414;text-shadow:2.5px 2.5px 0 #141414;transform:rotate(10deg);z-index:2}
.bubble{background:#fff;border:3px solid #141414;border-radius:16px;box-shadow:4px 4px 0 #141414;padding:10px 14px;font-weight:700;font-size:14px;max-width:230px;margin-top:16px;position:relative}
.bubble:after{content:"";position:absolute;right:34px;bottom:-13px;width:18px;height:18px;background:#fff;border-right:3px solid #141414;border-bottom:3px solid #141414;transform:rotate(45deg)}
.sub{font-size:16px;font-weight:600;margin-top:16px;max-width:420px}
.sub u{text-decoration-color:#ff5d8f;text-decoration-thickness:3px;text-underline-offset:4px}
.ver{display:inline-block;margin-top:14px;background:#1d9bf0;color:#fff;border:2.5px solid #141414;border-radius:10px;padding:5px 12px;font-weight:800;font-size:13px;box-shadow:3px 3px 0 #141414}
.searchbar{display:flex;margin-top:20px;background:#fff;border:3px solid #141414;border-radius:16px;box-shadow:5px 5px 0 #141414;overflow:hidden}
.searchbar input{flex:1;min-width:0;border:0;outline:0;padding:15px 16px;font:inherit;font-size:15px;background:transparent}
.searchbar button{background:#ff5d8f;color:#141414;border:0;border-left:3px solid #141414;padding:0 26px;font:inherit;font-weight:800;font-size:16px;cursor:pointer}
.sec-head{display:flex;align-items:center;justify-content:space-between;margin:30px 0 14px}
.sec-head h2{font-family:Bangers,cursive;font-weight:400;font-size:30px;letter-spacing:2px}
.sec-head a{font-weight:800;color:#141414;text-decoration:none;font-size:14px}
.cats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.cat{background:#fff;border:3px solid #141414;border-radius:16px;box-shadow:4px 4px 0 #141414;padding:13px 12px;cursor:pointer;text-align:left;font:inherit;transition:transform .12s}
.cat:active{transform:translate(2px,2px);box-shadow:2px 2px 0 #141414}
.cat .ic{font-size:24px;display:block;margin-bottom:5px}
.cat b{font-size:15px;display:block}
.cat span{font-size:11.5px;font-weight:700;color:#555}
.cat.active{background:#ffd21f}
.card{background:#fffdf4;border:3px solid #141414;border-radius:20px;box-shadow:6px 6px 0 #1d9bf0,6px 6px 0 3px #141414;padding:18px;margin-top:18px}
.card-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.method{background:#ffd21f;border:2.5px solid #141414;border-radius:10px;padding:4px 16px;font-weight:800;box-shadow:2.5px 2.5px 0 #141414;font-size:14px}
.method.blue{background:#1d9bf0;color:#fff}
.method.pink{background:#ff5d8f}
.path{font-size:clamp(19px,5vw,25px);font-weight:800;letter-spacing:-.3px;word-break:break-all}
.path em{font-style:normal;color:#1d9bf0}
.active-badge{margin-left:auto;background:#e9fbe9;color:#128a2e;border:2.5px solid #128a2e;border-radius:999px;padding:4px 13px;font-weight:800;font-size:13px}
.soon-badge{margin-left:auto;background:#fff0f5;color:#c2255c;border:2.5px solid #c2255c;border-radius:999px;padding:4px 13px;font-weight:800;font-size:13px}
.desc{margin-top:12px;font-size:15px;font-weight:600;line-height:1.55}
.meta{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:16px}
.meta div{border:2px solid #e5ddc8;border-radius:14px;padding:10px 12px;background:#fff}
.meta b{font-size:15px;display:block}
.meta span{font-size:11.5px;font-weight:700;color:#666}
.card-actions{display:flex;gap:10px;margin-top:16px}
.try{flex:1;background:#ffd21f;border:3px solid #141414;border-radius:14px;box-shadow:4px 4px 0 #141414;padding:14px;font:inherit;font-weight:800;font-size:16px;cursor:pointer}
.try:active{transform:translate(2px,2px);box-shadow:2px 2px 0 #141414}
.jsonbtn{background:#fff;border:3px solid #141414;border-radius:14px;box-shadow:4px 4px 0 #141414;padding:14px 18px;font:inherit;font-weight:800;cursor:pointer}
.try:disabled{background:#eee;color:#888;cursor:not-allowed;box-shadow:4px 4px 0 #bbb}
.hidden{display:none!important}
footer{text-align:center;margin-top:40px;font-weight:700;color:#555;font-size:13px}
.bottomnav{position:fixed;left:0;right:0;bottom:0;z-index:40;background:#fffdf4;border-top:3px solid #141414;display:flex;justify-content:space-around;padding:10px 8px calc(10px + env(safe-area-inset-bottom))}
.bottomnav a{color:#141414;text-decoration:none;font-weight:800;font-size:12px;text-align:center}
.bottomnav .ic{display:block;font-size:21px}
.bottomnav a.on{color:#c2255c}
.overlay{position:fixed;inset:0;background:rgba(20,20,20,.45);z-index:60;display:none;align-items:flex-end;justify-content:center}
.overlay.open{display:flex}
.sheet{background:#fffdf4;width:100%;max-width:680px;max-height:92vh;overflow:auto;border:3px solid #141414;border-bottom:0;border-radius:24px 24px 0 0;box-shadow:0 -6px 0 rgba(20,20,20,.15);padding:14px 18px 26px;background-image:radial-gradient(#f6c6d8 1.5px,transparent 1.6px);background-size:24px 24px}
.grab{width:56px;height:6px;border-radius:99px;background:#141414;margin:2px auto 16px}
.sheet-head{display:flex;align-items:center;gap:12px}
.close{margin-left:auto;width:42px;height:42px;border-radius:50%;border:3px solid #141414;background:#fff;box-shadow:3px 3px 0 #141414;font-size:17px;font-weight:800;cursor:pointer;flex-shrink:0}
.sheet h3{font-size:19px;margin:20px 0 12px}
.sheet h3 u{text-decoration-color:#ffd21f;text-decoration-thickness:4px;text-underline-offset:5px}
table{width:100%;border-collapse:separate;border-spacing:0;border:3px solid #141414;border-radius:14px;overflow:hidden;background:#fff}
th,td{padding:11px 12px;text-align:left;font-size:14px;border-bottom:2px solid #141414}
tr:last-child td{border-bottom:0}
th.y{background:#ffd21f}th.b{background:#1d9bf0;color:#fff}th.p{background:#ff8fb3}
code{background:#ffe3ee;border:2px solid #141414;border-radius:8px;padding:2px 9px;font-weight:800;font-family:inherit}
.req{background:#ff5d8f;color:#fff;border:2px solid #141414;border-radius:8px;padding:2px 10px;font-weight:800;font-size:12.5px}
label.flabel{display:block;font-weight:800;margin:20px 0 8px}
label.flabel i{color:#ff5d8f;font-style:normal}
.field{width:100%;border:3px solid #141414;border-radius:14px;padding:14px 15px;font:inherit;font-size:15px;background:#fff;outline:none;box-shadow:3px 3px 0 #ffd21f}
.hint{font-size:13px;font-weight:600;color:#555;margin-top:9px}
.sheet-actions{display:flex;gap:10px;margin-top:20px}
.reset{background:#fff;border:3px solid #141414;border-radius:14px;box-shadow:4px 4px 0 #141414;padding:14px 22px;font:inherit;font-weight:800;cursor:pointer}
.send{flex:1;background:#ff5d8f;border:3px solid #141414;border-radius:14px;box-shadow:4px 4px 0 #141414;padding:14px;font:inherit;font-weight:800;font-size:16px;cursor:pointer}
.send:disabled{opacity:.6}
.resp-note{text-align:center;font-weight:700;font-size:13px;margin-top:14px;color:#444}
pre{background:#141414;color:#b6f2c0;border:3px solid #141414;border-radius:14px;padding:15px;overflow:auto;font-size:12.5px;line-height:1.55;max-height:340px;margin-top:12px;white-space:pre-wrap;word-break:break-all}
.tabs{display:flex;gap:8px;margin-top:20px;flex-wrap:wrap}
.tab{background:#fff;border:2.5px solid #141414;border-radius:10px;padding:7px 15px;font:inherit;font-weight:800;cursor:pointer;box-shadow:2.5px 2.5px 0 #141414}
.tab.on{background:#ffd21f}
.copybtn{background:#1d9bf0;color:#fff;border:2.5px solid #141414;border-radius:10px;padding:7px 15px;font:inherit;font-weight:800;cursor:pointer;box-shadow:2.5px 2.5px 0 #141414;margin-left:auto}
@media(max-width:560px){.cats{grid-template-columns:repeat(4,1fr);gap:7px}.cat{padding:10px 7px}.cat b{font-size:12.5px}.cat span{font-size:10px}.cat .ic{font-size:19px}.meta{grid-template-columns:repeat(3,1fr);gap:7px}.meta div{padding:8px}.bubble{font-size:12.5px;padding:8px 11px;margin-top:12px}.mascotbox{width:34%}}
</style>
</head>
<body>
<header><div class="head">
<div class="logo">R<b>/&gt;</b></div>
<div class="brand">ReyCode</div><span class="apibadge">API</span>
<div class="sp"></div>
<button class="iconbtn" onclick="document.getElementById('search').focus()" aria-label="Cari">🔍</button>
<button class="iconbtn yellow" onclick="document.getElementById('kategori').scrollIntoView({behavior:'smooth'})" aria-label="Menu">☰</button>
</div></header>
<main class="wrap">
<section class="hero">
<span class="pill">★ DOKUMENTASI REST API</span>
<div class="hero-flex">
<div class="hero-title"><h1><span class="l1">ReyCode</span><span class="l2">API</span></h1></div>
<div class="mascotbox"><div class="pow">POW!</div><img src="/mascot.webp" alt="ReyCode"></div>
</div>
<div class="bubble">Semua endpoint siap dipakai!</div>
<p class="sub">Dokumentasi lengkap, <u>cepat &amp; mudah</u> untuk developer Indonesia.</p>
<span class="ver">v1.0.0 • STABLE</span>
<div class="searchbar"><input id="search" placeholder="Cari endpoint... misal: tiktok, yt, ai" oninput="filterCards()"><button onclick="filterCards()">Cari ✨</button></div>
</section>

<div class="sec-head" id="kategori"><h2>⚡ KATEGORI</h2><a href="#" onclick="setCat('all',this);return false">Lihat Semua &gt;</a></div>
<div class="cats">
<button class="cat active" data-catbtn="download" onclick="setCat('download',this)"><span class="ic">📁</span><b>Download</b><span>1 Endpoint ●</span></button>
<button class="cat" data-catbtn="tools" onclick="setCat('tools',this)"><span class="ic">🔧</span><b>Tools</b><span>Segera Hadir</span></button>
<button class="cat" data-catbtn="search" onclick="setCat('search',this)"><span class="ic">🔎</span><b>Search</b><span>Segera Hadir</span></button>
<button class="cat" data-catbtn="ai" onclick="setCat('ai',this)"><span class="ic">🤖</span><b>AI</b><span>Segera Hadir</span></button>
<button class="cat" data-catbtn="system" onclick="setCat('system',this)"><span class="ic">⚙️</span><b>System</b><span>1 Endpoint ●</span></button>
</div>

<div id="cards">
<article class="card" data-cat="download" data-name="tiktok download video foto audio">
<div class="card-top"><span class="method">GET</span><span class="path">/download/<em>tiktok</em></span><span class="active-badge">● Active</span></div>
<p class="desc">Download video TikTok tanpa watermark dalam kualitas terbaik. Support video, foto slide &amp; audio.</p>
<div class="meta"><div><b>1</b><span>Parameter</span></div><div><b>⚡ Cepat</b><span>Response JSON</span></div><div><b>Tanpa Auth</b><span>Gratis ★</span></div></div>
<div class="card-actions"><button class="try" onclick="openSheet()">Coba Endpoint →</button><button class="jsonbtn" onclick="openSheet()">&lt;/&gt; JSON</button></div>
</article>

<article class="card" data-cat="system" data-name="status system health">
<div class="card-top"><span class="method blue">GET</span><span class="path">/status</span><span class="active-badge">● Active</span></div>
<p class="desc">Cek status server ReyCode API, versi, dan daftar endpoint yang aktif.</p>
<div class="meta"><div><b>0</b><span>Parameter</span></div><div><b>⚡ Cepat</b><span>Response JSON</span></div><div><b>Tanpa Auth</b><span>Gratis ★</span></div></div>
<div class="card-actions"><button class="try" onclick="tryStatus(this)">Coba Endpoint →</button><button class="jsonbtn" onclick="tryStatus(this)">&lt;/&gt; JSON</button></div>
<pre class="hidden" id="statusOut"></pre>
</article>

<article class="card" data-cat="download" data-name="mediafire download">
<div class="card-top"><span class="method blue">GET</span><span class="path">/download/<em>mediafire</em></span><span class="soon-badge">Coming Soon</span></div>
<p class="desc">Download file MediaFire langsung dari link.</p>
<div class="card-actions"><button class="try" disabled>Segera Hadir</button></div>
</article>

<article class="card" data-cat="tools" data-name="amfinder tools preset alight motion">
<div class="card-top"><span class="method pink">GET</span><span class="path">/tools/<em>amfinder</em></span><span class="soon-badge">Coming Soon</span></div>
<p class="desc">Cari preset Alight Motion dari link TikTok atau YouTube.</p>
<div class="card-actions"><button class="try" disabled>Segera Hadir</button></div>
</article>

<article class="card" data-cat="search" data-name="search tiktok">
<div class="card-top"><span class="method blue">GET</span><span class="path">/search/<em>tiktok</em></span><span class="soon-badge">Coming Soon</span></div>
<p class="desc">Cari video TikTok berdasarkan kata kunci.</p>
<div class="card-actions"><button class="try" disabled>Segera Hadir</button></div>
</article>

<article class="card" data-cat="ai" data-name="ai chat">
<div class="card-top"><span class="method pink">POST</span><span class="path">/ai/<em>chat</em></span><span class="soon-badge">Coming Soon</span></div>
<p class="desc">Ngobrol dengan AI lewat REST API.</p>
<div class="card-actions"><button class="try" disabled>Segera Hadir</button></div>
</article>
</div>

<footer>ReyCode API • restapi.reycode.loc.cc</footer>
</main>

<nav class="bottomnav">
<a href="#" class="on"><span class="ic">🏠</span>Home</a>
<a href="#kategori"><span class="ic">&lt;/&gt;</span>Endpoint</a>
<a href="#kategori"><span class="ic">🕐</span>Riwayat</a>
<a href="#" onclick="window.scrollTo({top:0,behavior:'smooth'});return false"><span class="ic">👤</span>Tentang</a>
</nav>

<div class="overlay" id="overlay" onclick="if(event.target===this)closeSheet()">
<div class="sheet">
<div class="grab"></div>
<div class="sheet-head"><span class="method">GET</span><span class="path">/download/<em>tiktok</em></span><button class="close" onclick="closeSheet()">✕</button></div>
<h3><u>Parameter</u> Request</h3>
<table>
<tr><th class="y">Parameter</th><th class="b">URL</th><th class="p">Wajib</th></tr>
<tr><td><code>url</code></td><td>https://www.tiktok.com/@...</td><td><span class="req">Wajib*</span></td></tr>
</table>
<label class="flabel" for="urlInput">URL <i>*</i></label>
<input class="field" id="urlInput" placeholder="https://www.tiktok.com/@reycode/video/728...">
<p class="hint">Masukkan URL video TikTok yang ingin di-download.</p>
<div class="sheet-actions">
<button class="reset" onclick="resetSheet()">↻ Reset</button>
<button class="send" id="sendBtn" onclick="sendRequest()">✈ Kirim Request ★</button>
</div>
<p class="resp-note">⚡ Response JSON • Tanpa Auth</p>
<pre class="hidden" id="result"></pre>
<div class="tabs">
<button class="tab on" data-tab="curl" onclick="setTab('curl',this)">cURL</button>
<button class="tab" data-tab="node" onclick="setTab('node',this)">Node.js</button>
<button class="tab" data-tab="fetch" onclick="setTab('fetch',this)">Fetch</button>
<button class="copybtn" onclick="copyCode(this)">Salin</button>
</div>
<pre id="codeOut"></pre>
</div>
</div>

<script>
var currentTab='curl';
function endpointUrl(){
  var u=document.getElementById('urlInput').value.trim()||'https://vt.tiktok.com/xxxx';
  return location.origin+'/download/tiktok?url='+encodeURIComponent(u);
}
function codeText(){
  var url=endpointUrl();
  if(currentTab==='curl')return 'curl "'+url+'"';
  if(currentTab==='node')return 'const axios = require("axios");\n\nconst { data } = await axios.get("'+url+'");\nconsole.log(data.result);';
  return 'const res = await fetch("'+url+'");\nconst data = await res.json();\nconsole.log(data.result);';
}
function renderCode(){document.getElementById('codeOut').textContent=codeText();}
function setTab(name,btn){
  currentTab=name;
  document.querySelectorAll('.tab').forEach(function(t){t.classList.remove('on')});
  btn.classList.add('on');
  renderCode();
}
function copyCode(btn){
  navigator.clipboard.writeText(codeText()).then(function(){
    btn.textContent='Tersalin ✓';
    setTimeout(function(){btn.textContent='Salin'},1500);
  });
}
function openSheet(){
  document.getElementById('overlay').classList.add('open');
  document.body.style.overflow='hidden';
  renderCode();
}
function closeSheet(){
  document.getElementById('overlay').classList.remove('open');
  document.body.style.overflow='';
}
function resetSheet(){
  document.getElementById('urlInput').value='';
  var r=document.getElementById('result');
  r.classList.add('hidden');r.textContent='';
  renderCode();
}
function sendRequest(){
  var u=document.getElementById('urlInput').value.trim();
  var r=document.getElementById('result');
  var btn=document.getElementById('sendBtn');
  r.classList.remove('hidden');
  if(!u){r.textContent=JSON.stringify({status:false,creator:'ReyCode',message:'Parameter url wajib diisi.'},null,2);return;}
  btn.disabled=true;btn.textContent='Mengirim...';
  r.textContent='Loading...';
  fetch('/download/tiktok?url='+encodeURIComponent(u))
    .then(function(res){return res.json()})
    .then(function(data){r.textContent=JSON.stringify(data,null,2);renderCode();})
    .catch(function(e){r.textContent=JSON.stringify({status:false,creator:'ReyCode',message:String(e)},null,2);})
    .finally(function(){btn.disabled=false;btn.textContent='✈ Kirim Request ★';});
}
function tryStatus(){
  var out=document.getElementById('statusOut');
  out.classList.remove('hidden');out.textContent='Loading...';
  fetch('/status').then(function(res){return res.json()})
    .then(function(data){out.textContent=JSON.stringify(data,null,2);})
    .catch(function(e){out.textContent=String(e);});
}
var currentCat='all';
function setCat(cat,btn){
  currentCat=cat;
  document.querySelectorAll('[data-catbtn]').forEach(function(b){b.classList.toggle('active',b.getAttribute('data-catbtn')===cat)});
  filterCards();
}
function filterCards(){
  var q=document.getElementById('search').value.trim().toLowerCase();
  document.querySelectorAll('#cards .card').forEach(function(card){
    var okCat=currentCat==='all'||card.getAttribute('data-cat')===currentCat;
    var okQ=!q||card.getAttribute('data-name').indexOf(q)>-1||card.textContent.toLowerCase().indexOf(q)>-1;
    card.classList.toggle('hidden',!(okCat&&okQ));
  });
}
document.getElementById('urlInput').addEventListener('input',renderCode);
if(location.hash==='#tiktok')openSheet();
renderCode();
</script>
</body>
</html>`
