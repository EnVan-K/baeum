/*
 * 🏫 선생님 본부 공용 메뉴 — 선생님 화면마다 같은 자리·같은 모양
 *   <script src="../shared/teacher-nav.js" data-here="class"></script>  → .wrap 맨 위에 메뉴 + 백업 알림을 넣음
 *   data-inject="no" 이면 넣지 않고 window.TeacherNav.html(here) 로 직접 그려 씀 (레이드 TV처럼 화면을 스스로 그리는 곳)
 *   💾 "백업한 지 오래됐어요" 알림은 본부에서만, "자동 백업이 쉬고 있어요"는 모든 선생님 화면에서
 *   🚦 방이 열린 화면에서는 메뉴·링크가 새 탭으로 열림 (같은 탭에서 떠나면 학생들이 끊기므로)
 *   학생 화면(../index.html, ../play/…)에서는 쓰지 않아요.
 */
(function () {
  const me = document.currentScript, HERE = (me && me.dataset.here) || "", AUTO = !(me && me.dataset.inject === "no");
  const ITEMS = [
    ["home", "index.html", "🏫", "본부"],
    ["class", "class.html", "🏁", "레이싱"],
    ["raid", "raid-tv.html", "🐉", "레이드"],
    ["escape", "escape-tv.html", "🔐", "방탈출"],
    ["land", "land-tv.html", "🏝️", "탐정 섬"],
    ["town", "../play/village.html", "🏡", "마을"],
    ["sets", "sets.html", "📚", "문제 세트"],
    ["report", "report.html", "📈", "결과판"],
    ["vault", "vault.html", "🗄️", "백업"],
    ["check", "check.html", "📡", "연결 점검"],
    ["help", "help.html", "❔", "쓰는 법"],
  ];
  const css = `.tnav{display:flex;gap:2px;align-items:center;overflow-x:auto;scrollbar-width:thin;margin:0 0 10px;padding:6px;background:var(--panel,#fff);border:1px solid var(--line,#dde3ee);border-radius:14px;-webkit-overflow-scrolling:touch}
.tnav a{flex:0 0 auto;text-decoration:none;color:var(--ink,#1f2430);font-weight:800;font-size:.86rem;padding:7px 8px;border-radius:10px;white-space:nowrap}
.tnav a:hover{background:var(--soft,#f1f4f9)} .tnav a.on{background:var(--accent,#2f6fdf);color:var(--accent-ink,#fff)}
.tnav .sep{flex:0 0 1px;align-self:stretch;background:var(--line,#dde3ee);margin:4px 2px}
.tnote{background:#fff6dc;color:#6b5200;border-radius:12px;padding:8px 12px;font-size:.86rem;margin:0 0 10px}
.tnote button{font:inherit;font-weight:800;border:1px solid #e8c766;background:#fff;border-radius:9px;padding:4px 10px;cursor:pointer;margin-left:4px}
body.tv .tnav,body.tv .tnote,body.fight .tnav,body.fight .tnote{display:none}`;
  function html(here) {
    here = here || HERE;
    return `<nav class="tnav" aria-label="선생님 본부 메뉴">${ITEMS.map(([k, href, e, n], i) => (i === 1 || i === 6 ? `<span class="sep"></span>` : "") + `<a href="${href}" class="${k === here ? "on" : ""}"${k === here ? ' aria-current="page"' : ""}>${e} ${n}</a>`).join("")}</nav><div id="tnBk"></div>`;
  }
  // 💾 백업 알림 — 모든 선생님 화면에서 한 곳(이 파일)만 맡음
  function paintBk() {
    const box = document.getElementById("tnBk"), BK = window.Game && window.Game.Backup; if (!box || !BK) return;
    const s = BK.stats(), last = BK.lastAt(), d = last ? Math.floor((Date.now() - last) / 864e5) : -1;
    box.innerHTML = BK.state === "need" ? `<div class="tnote">📁 자동 백업이 잠시 쉬고 있어요 (브라우저를 다시 열면 한 번 허락이 필요해요). <button id="tnOn">📁 다시 켜기</button></div>`
      : (s.nicks || s.days) && (d < 0 || d > 7) && HERE === "home" ? `<div class="tnote">💾 학급 백업을 ${d < 0 ? "<b>아직 한 번도 안 했어요</b>" : `<b>${d}일 전</b>에 마지막으로 했어요`}. <button id="tnSave">💾 지금 백업</button> <a href="vault.html">자동 백업 켜기 →</a></div>` : "";
    const a = document.getElementById("tnOn"); if (a) a.onclick = async () => { await BK.turnOn(); paintBk(); };
    const b = document.getElementById("tnSave"); if (b) b.onclick = () => { BK.download(); paintBk(); };
  }
  function mount() {
    if (!document.getElementById("tnavCss")) { const st = document.createElement("style"); st.id = "tnavCss"; st.textContent = css; document.head.appendChild(st); }
    if (AUTO) { const w = document.querySelector(".wrap") || document.body; const d = document.createElement("div"); d.innerHTML = html(); while (d.firstChild) w.insertBefore(d.lastChild, w.firstChild); }
    const nav = document.querySelector(".tnav"), on = nav && nav.querySelector("a.on");   // 휴대폰: 지금 화면 단추가 보이게
    if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - nav.clientWidth / 2 + on.offsetWidth / 2;
    const BK = window.Game && window.Game.Backup;
    if (BK) { BK.on(paintBk); if (BK.state === "off") BK.init(); }
    paintBk();
  }
  const ROOM = { class: ["race", "class:code"], raid: ["raid", "raid:code"], escape: ["escape", "escape:code"], land: ["land", "land:code"] }[HERE];
  const roomOpen = () => { if (!ROOM) return false; try { const r = JSON.parse(localStorage.getItem("edu:rooms") || "{}")[ROOM[0]]; return !!(r && r.code && r.code === sessionStorage.getItem(ROOM[1])); } catch (e) { return false; } };
  document.addEventListener("click", e => { const a = e.target.closest && e.target.closest("a[href]"); if (!a || a.target || a.hasAttribute("download") || a.getAttribute("href").startsWith("#") || !roomOpen()) return;
    e.preventDefault(); window.open(a.href, "_blank"); }, true);
  window.TeacherNav = { html, paintBk, ITEMS };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
