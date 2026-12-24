/*
 * 📒 학생 '돌아가기 줄' — 모든 활동실(레이싱·레이드·마을·던전)에서 같은 모양·같은 말로 포트폴리오에 돌아가요
 *   StudentBar.html({ game: "raid", me: "🦦 씩씩한 수달 301" })  → 시작·대기·끝 화면 맨 위에 넣는 줄
 *   StudentBar.fab()                                            → 걸어 다니는 3D 화면의 작은 📒 단추(게임 단추들 옆에)
 *   StudentBar.setLeave(fn)  나가기 전에 할 일(방에 '나가요' 알리기 등) · StudentBar.setBusy(fn)  "정말 나갈까요?" 물을 말(없으면 null)
 *   data-sb-home 이 붙은 무엇이든 누르면 포트폴리오로 가요.
 *   돌아가면 포트폴리오가 'sb:since'(활동을 시작한 때) 뒤로 얻은 코인·보물을 보여 줘요.
 *   선생님 미리 보기(preview)·TV 화면에서는 아무것도 그리지 않아요.
 */
(function () {
  const me = document.currentScript, HUB = (me && me.dataset.hub) || "../index.html";
  const GAMES = { racer: ["🏁", "정답 레이싱"], raid: ["🐉", "보스 레이드"], town: ["🏡", "배움 마을"], dungeon: ["⚔️", "지식 던전"], escape: ["🔐", "모둠 방탈출"], land: ["🏝️", "탐정 섬"] };
  let leave = null, busy = null, off = false;
  const css = `.sbar{display:flex;align-items:center;gap:8px;max-width:640px;margin:10px auto;padding:6px 6px 6px 6px;background:rgba(255,255,255,.94);color:#1f2430;border-radius:16px;box-shadow:0 2px 10px rgba(0,0,0,.12);font-family:inherit;position:relative;z-index:5}
.sbar .sb-home{flex:0 0 auto;font:inherit;font-weight:900;font-size:.95rem;border:0;border-radius:12px;padding:8px 12px;background:#2f6fdf;color:#fff;cursor:pointer;text-decoration:none;white-space:nowrap}
.sbar .sb-home:active{transform:scale(.97)}
.sbar .sb-g{flex:1;min-width:0;font-weight:900;font-size:.92rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sbar .sb-me{flex:0 1 auto;min-width:0;font-weight:700;font-size:.82rem;color:#5a6275;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sb-fab{font:inherit;font-weight:900;border:0;border-radius:14px;padding:8px 11px;background:#2f6fdf;color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25);font-size:.9rem;white-space:nowrap;pointer-events:auto}
@media (max-width:420px){.sbar .sb-me{display:none}}
@media (max-width:560px){.sb-fab .sb-t{display:none}.sb-fab{padding:8px 10px;font-size:1.05rem}}`;
  const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function html(o) {
    if (off) return "";
    o = o || {}; const g = GAMES[o.game] || ["🎮", o.game || ""];
    return `<div class="sbar" role="navigation" aria-label="돌아가기"><button type="button" class="sb-home" data-sb-home>← 📒 내 포트폴리오</button><span class="sb-g">${g[0]} ${esc(g[1])}</span>${o.me ? `<span class="sb-me">${esc(o.me)}</span>` : ""}</div>`;
  }
  const fab = () => off ? "" : `<button type="button" class="sb-fab" data-sb-home title="내 포트폴리오로 돌아가기" aria-label="내 포트폴리오로 돌아가기">📒<span class="sb-t"> 내 포트폴리오</span></button>`;
  async function go() {
    const m = busy && busy(); if (m && !await window.Game.ask(m)) return;
    try { if (leave) leave(); } catch (e) {}
    setTimeout(() => { location.href = HUB; }, 60);   // '나가요' 알림이 먼저 나가게 아주 잠깐 기다림
  }
  function init() {
    const q = new URLSearchParams(location.search);
    let pv = false; try { pv = !q.has("room") && /racer\.html$/.test(location.pathname) && sessionStorage.getItem("demo-racer:preview") === "1"; } catch (e) {}   // 레이싱은 미리 보기 표시를 주소에서 지우고 탭에 기억함
    off = q.has("preview") || pv || (me && me.dataset.tv === "auto" && !q.has("play") && !q.has("room"));
    if (off) return;
    if (!document.getElementById("sbCss")) { const st = document.createElement("style"); st.id = "sbCss"; st.textContent = css; document.head.appendChild(st); }
    try { if (!sessionStorage.getItem("sb:since")) sessionStorage.setItem("sb:since", String(Date.now() - 2000)); } catch (e) {}   // 포트폴리오를 거치지 않고 바로 들어와도 '이번에 얻은 것'을 셀 수 있게
    document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-sb-home]"); if (!b) return; e.preventDefault(); e.stopPropagation(); go(); }, true);
  }
  init();
  window.StudentBar = { html, fab, go, setLeave: f => { leave = f; }, setBusy: f => { busy = f; }, get off() { return off; }, GAMES };
})();
