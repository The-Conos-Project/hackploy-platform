package update

// progressIndexHTML is served by a temporary nginx container while the
// platform recreates. Admins who started the update (localStorage or
// ?progress=1) see a terminal with every step and a progress bar. Everyone
// else (students) sees a short "being updated" message.
//
// progress.json carries {"pct", "msg", "detail", "done"}; msg is a step key
// (prepare, ui, pull, recreate, proxy, done) translated here. Unknown values
// are shown as they are.
//
// This is a Go raw string: no backticks inside. It is passed to Sprintf as an
// argument, so % needs no escaping.
const progressIndexHTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="robots" content="noindex"/>
<title>Hackploy</title>
<style>
  @font-face { font-family: "Space Grotesk"; src: url("/fonts/space-grotesk/space-grotesk-latin-500-normal.woff2") format("woff2"); font-weight: 500; font-display: swap; }
  @font-face { font-family: "Space Grotesk"; src: url("/fonts/space-grotesk/space-grotesk-latin-700-normal.woff2") format("woff2"); font-weight: 700; font-display: swap; }
  @font-face { font-family: "JetBrains Mono"; src: url("/fonts/jetbrains-mono/jetbrains-mono-latin-400-normal.woff2") format("woff2"); font-weight: 400; font-display: swap; }
  @font-face { font-family: "JetBrains Mono"; src: url("/fonts/jetbrains-mono/jetbrains-mono-latin-500-normal.woff2") format("woff2"); font-weight: 500; font-display: swap; }
  :root {
    color-scheme: dark;
    --bg: #0b0e1c;
    --card: #111527;
    --bar: #161b31;
    --fg: #f5f6fa;
    --muted: #8b93ad;
    --dim: #4b5272;
    --border: #252b45;
    --signal: #4ade80;
    --amber: #fbbf24;
    --sans: "Space Grotesk", ui-sans-serif, system-ui, sans-serif;
    --mono: "JetBrains Mono", ui-monospace, monospace;
  }
  * { box-sizing: border-box; }
  html, body { height: 100%; }
  body {
    margin: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 28px;
    padding: 24px;
    background: var(--bg);
    color: var(--fg);
    font-family: var(--sans);
    overflow: hidden;
  }
  body::before {
    content: "";
    position: fixed;
    inset: 0;
    z-index: -1;
    background-image:
      radial-gradient(rgba(245,246,250,.14) 1px, transparent 1px),
      linear-gradient(to right, rgba(245,246,250,.035) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(245,246,250,.035) 1px, transparent 1px);
    background-size: 24px 24px, 96px 96px, 96px 96px;
    -webkit-mask-image: radial-gradient(ellipse at center, #000 15%, transparent 72%);
    mask-image: radial-gradient(ellipse at center, #000 15%, transparent 72%);
  }
  body::after {
    content: "";
    position: fixed;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background: repeating-linear-gradient(to bottom, rgba(245,246,250,.025) 0 1px, transparent 1px 3px);
  }
  .brand { display: flex; align-items: center; gap: 12px; font-weight: 700; font-size: 20px; letter-spacing: -0.02em; }
  .brand svg { width: 30px; height: 30px; }
  .node { fill: var(--fg); }
  .node.core { fill: var(--signal); animation: core 1.6s ease-in-out infinite; transform-origin: 16px 16px; }
  .node.n { animation: blink 2.4s ease-in-out infinite; }
  @keyframes core { 50% { transform: scale(1.25); } }
  @keyframes blink { 0%, 100% { opacity: .35; } 50% { opacity: 1; } }

  .term {
    position: relative;
    width: min(640px, 100%);
    border: 1px solid var(--border);
    border-radius: 6px;
    background: rgba(17,21,39,.92);
    box-shadow: 0 30px 80px -30px rgba(0,0,0,.7);
  }
  .term::before, .term::after {
    content: "";
    position: absolute;
    width: 12px;
    height: 12px;
    border: 0 solid var(--fg);
    opacity: .7;
  }
  .term::before { top: -1px; left: -1px; border-top-width: 1px; border-left-width: 1px; }
  .term::after { bottom: -1px; right: -1px; border-bottom-width: 1px; border-right-width: 1px; }
  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 38px;
    padding: 0 14px;
    border-bottom: 1px solid var(--border);
    background: var(--bar);
    border-radius: 6px 6px 0 0;
    font-family: var(--mono);
    font-size: 12px;
    color: var(--muted);
  }
  .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--border); }
  .bar .name { margin-left: 8px; }
  .bar .state { margin-left: auto; display: inline-flex; align-items: center; gap: 8px; color: var(--signal); text-transform: uppercase; letter-spacing: .12em; font-size: 11px; }
  .live { width: 7px; height: 7px; border-radius: 50%; background: var(--signal); animation: pulse 1.6s ease-out infinite; }
  @keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(74,222,128,.6); } 70%, 100% { box-shadow: 0 0 0 7px rgba(74,222,128,0); } }

  .body { padding: 20px 20px 22px; font-family: var(--mono); font-size: 13px; line-height: 1.75; }
  h1 { margin: 0 0 4px; font-family: var(--sans); font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
  .lead { margin: 0 0 18px; color: var(--muted); font-family: var(--sans); font-size: 15px; line-height: 1.5; }
  .log { margin: 0 0 18px; padding: 0; list-style: none; min-height: 120px; }
  .log li { display: flex; gap: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--muted); }
  .log li .ts { color: var(--dim); }
  .log li .ok { color: var(--signal); }
  .log li .run { color: var(--amber); }
  .log li.current { color: var(--fg); }
  .log li .detail { color: var(--dim); overflow: hidden; text-overflow: ellipsis; }
  .cursor { display: inline-block; width: .6em; height: 1.1em; vertical-align: text-bottom; background: var(--signal); animation: cur 1s step-end infinite; }
  @keyframes cur { 50% { opacity: 0; } }
  .progress { display: flex; align-items: center; gap: 12px; color: var(--muted); }
  .blocks { flex: 1; display: grid; grid-template-columns: repeat(32, 1fr); gap: 3px; }
  .blocks i { height: 12px; border-radius: 1px; background: var(--border); transition: background .25s ease; }
  .blocks i.on { background: var(--signal); }
  .pct { min-width: 4ch; text-align: right; color: var(--fg); font-weight: 500; }
  .foot { margin-top: 14px; color: var(--dim); font-size: 12px; }

  .student { text-align: center; }
  .student .lead { margin: 0 auto 18px; max-width: 46ch; }
  .scan { width: 180px; height: 2px; margin: 0 auto; background: var(--border); position: relative; overflow: hidden; border-radius: 2px; }
  .scan::after { content: ""; position: absolute; inset: 0; width: 40%; background: var(--signal); animation: scan 1.4s ease-in-out infinite; }
  @keyframes scan { 0% { transform: translateX(-100%); } 100% { transform: translateX(250%); } }

  .admin-only { display: none; }
  body.is-admin .admin-only { display: block; }
  body.is-admin .student-only { display: none; }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
</style>
</head>
<body>
  <div class="brand">
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle class="node n" cx="16" cy="4" r="3"/>
      <circle class="node n" cx="26.4" cy="10" r="3" style="animation-delay:.3s"/>
      <circle class="node n" cx="26.4" cy="22" r="3" style="animation-delay:.6s"/>
      <circle class="node n" cx="16" cy="28" r="3" style="animation-delay:.9s"/>
      <circle class="node n" cx="5.6" cy="22" r="3" style="animation-delay:1.2s"/>
      <circle class="node n" cx="5.6" cy="10" r="3" style="animation-delay:1.5s"/>
      <circle class="node core" cx="16" cy="16" r="4"/>
    </svg>
    Hackploy
  </div>

  <div class="term">
    <div class="bar">
      <span class="dot"></span><span class="dot"></span><span class="dot"></span>
      <span class="name">hackploy-update</span>
      <span class="state"><span class="live"></span><span id="state">update</span></span>
    </div>

    <div class="body student-only student">
      <h1 id="s-title">Updating</h1>
      <p class="lead" id="s-msg">The platform is being updated. Please wait a moment.</p>
      <div class="scan"></div>
    </div>

    <div class="body admin-only">
      <h1 id="a-title">Updating Hackploy</h1>
      <p class="lead" id="a-lead">Labs and data stay as they are. This page reloads when the update is done.</p>
      <ul class="log" id="log"></ul>
      <div class="progress">
        <div class="blocks" id="blocks"></div>
        <span class="pct" id="pct">0%</span>
      </div>
      <div class="foot" id="foot">docker compose pull &amp;&amp; up -d platform</div>
    </div>
  </div>
<script>
(function () {
  var i18n = {
    en: {
      title: "Updating Hackploy",
      lead: "Labs and data stay as they are. This page reloads when the update is done.",
      sTitle: "Hackploy is updating",
      student: "The platform is being updated. Please wait a moment.",
      done: "Update complete. Reloading.",
      state: "update",
      stateDone: "done",
      steps: {
        prepare: "Preparing the update",
        ui: "Starting this progress page",
        pull: "Downloading the new version",
        recreate: "Restarting the platform",
        proxy: "Restoring the proxy",
        done: "Update complete"
      }
    },
    uz: {
      title: "Hackploy yangilanmoqda",
      lead: "Lablar va maʼlumotlar saqlanib qoladi. Yangilanish tugagach sahifa qayta yuklanadi.",
      sTitle: "Hackploy yangilanmoqda",
      student: "Platforma yangilanmoqda. Iltimos, biroz kuting.",
      done: "Yangilanish tugadi. Qayta yuklanmoqda.",
      state: "yangilanish",
      stateDone: "tayyor",
      steps: {
        prepare: "Yangilanish tayyorlanmoqda",
        ui: "Ushbu sahifa ishga tushirilmoqda",
        pull: "Yangi versiya yuklab olinmoqda",
        recreate: "Platforma qayta ishga tushirilmoqda",
        proxy: "Proksi tiklanmoqda",
        done: "Yangilanish tugadi"
      }
    }
  };

  function readLang() {
    try {
      var v = localStorage.getItem("hackploy_lang");
      if (v === "uz" || v === "en") return v;
    } catch (_) {}
    var m = document.cookie.match(/(?:^|; )hackploy_lang=([^;]*)/);
    if (m && (m[1] === "uz" || m[1] === "en")) return m[1];
    return "uz";
  }
  function isAdminView() {
    try { if (localStorage.getItem("hackploy_update_admin") === "1") return true; } catch (_) {}
    return new URLSearchParams(location.search).get("progress") === "1";
  }
  function $(id) { return document.getElementById(id); }
  function text(id, v) { $(id).textContent = v; }
  function stamp() {
    var d = new Date();
    return [d.getHours(), d.getMinutes(), d.getSeconds()].map(function (n) { return (n < 10 ? "0" : "") + n; }).join(":");
  }

  var lang = readLang();
  var t = i18n[lang] || i18n.en;
  var admin = isAdminView();
  document.documentElement.lang = lang;
  document.title = t.title;
  text("a-title", t.title);
  text("a-lead", t.lead);
  text("s-title", t.sTitle);
  text("s-msg", t.student);
  text("state", t.state);
  if (admin) document.body.classList.add("is-admin");

  var blocks = $("blocks");
  for (var b = 0; b < 32; b++) blocks.appendChild(document.createElement("i"));

  var log = $("log");
  var lastKey = "";
  function addStep(key, detail) {
    var prev = log.lastElementChild;
    if (prev) {
      prev.classList.remove("current");
      var mark = prev.querySelector(".run");
      if (mark) { mark.className = "ok"; mark.textContent = "[ ok ]"; }
      var cur = prev.querySelector(".cursor");
      if (cur) cur.remove();
    }
    var li = document.createElement("li");
    li.className = "current";
    var ts = document.createElement("span"); ts.className = "ts"; ts.textContent = stamp();
    var st = document.createElement("span"); st.className = "run"; st.textContent = "[ .. ]";
    var msg = document.createElement("span"); msg.textContent = (t.steps[key] || key);
    li.appendChild(ts); li.appendChild(st); li.appendChild(msg);
    if (detail) { var dt = document.createElement("span"); dt.className = "detail"; dt.textContent = detail; li.appendChild(dt); }
    var c = document.createElement("span"); c.className = "cursor"; li.appendChild(c);
    log.appendChild(li);
  }
  function setPct(p) {
    var on = Math.round((p / 100) * 32);
    for (var i = 0; i < 32; i++) blocks.children[i].className = i < on ? "on" : "";
    text("pct", p + "%");
  }

  var finished = false;
  async function tick() {
    if (finished) return;
    try {
      var r = await fetch("/progress.json?ts=" + Date.now(), { cache: "no-store" });
      if (!r.ok) return;
      var j = await r.json();
      var pct = Math.max(0, Math.min(100, Number(j.pct) || 0));
      var key = String(j.msg || "");
      if (admin) {
        setPct(pct);
        if (key && key !== lastKey) { addStep(key, j.detail ? String(j.detail) : ""); lastKey = key; }
      }
      if (j.done) {
        finished = true;
        text("state", t.stateDone);
        if (admin) {
          var last = log.lastElementChild;
          if (last) { var m = last.querySelector(".run"); if (m) { m.className = "ok"; m.textContent = "[ ok ]"; } }
          text("foot", t.done);
        } else {
          text("s-msg", t.done);
        }
        try { localStorage.removeItem("hackploy_update_admin"); } catch (_) {}
        setTimeout(function () { location.href = "/sign-in"; }, 1500);
      }
    } catch (_) {}
  }
  tick();
  setInterval(tick, 800);
})();
</script>
</body>
</html>
`
