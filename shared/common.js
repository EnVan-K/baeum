/*
 * 세 데모가 함께 쓰는 엔진
 *  - QuizEngine : 라이트너(Leitner) 상자 방식 간격 반복. 틀린 문제는 1번 상자로 돌아가 곧 다시 나오고,
 *                 맞힐수록 높은 상자로 올라가 점점 드물게 나옵니다. (데모에서는 '문제 수'를 시간 단위로 사용)
 *  - showQuiz   : 문제 팝업. Promise<boolean>(정답 여부)을 돌려줍니다.
 *  - Store      : localStorage 저장 (사용 불가 환경에서도 게임이 돌아가도록 try/catch)
 */
(function () {
  const Store = {
    load(key, fallback) {
      try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
    },
    save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {} },
    clear(key) { try { localStorage.removeItem(key); } catch (e) {} }
  };

  // 상자별 다음 출제까지의 간격(문제 수). 상자 5 = 마스터
  const INTERVAL = [0, 3, 6, 10, 18, 30];

  class QuizEngine {
    constructor(key, bank) {   // bank를 주면 그 문제들로(선생님 문제 세트), 없으면 공용 문제은행
      this.key = key + ":srs";
      this.bank = (bank || window.QUESTION_BANK).map((q, i) => Object.assign({ id: i }, q));
      const saved = Store.load(this.key, null);
      this.turn = saved ? saved.turn : 0;
      this.cards = saved ? saved.cards : {};
      this.lastId = -1;
    }
    card(id) { return this.cards[id] || { box: 0, due: 0, right: 0, wrong: 0 }; }
    next(filter) {
      this.turn++;
      // 🎒 학년 맞춤: 기본 문제에 g("12"·"34"·"56"처럼 맞는 학년)가 있으면 지금 학년 것만 — 모자라면 학년을 빼고 다시
      const gr = String(QuizEngine.gradeOf ? QuizEngine.gradeOf() || "" : ""), gOK = q => !gr || !q.g || String(q.g).includes(gr);
      let pool = this.bank.filter(q => q.id !== this.lastId && (!filter || filter(q)) && gOK(q));
      if (!pool.length) pool = this.bank.filter(q => q.id !== this.lastId && (!filter || filter(q)));
      if (!pool.length) pool = this.bank.filter(q => q.id !== this.lastId);
      const rnd = a => a[Math.floor(Math.random() * a.length)];
      const due = pool.filter(q => this.card(q.id).box > 0 && this.card(q.id).due <= this.turn);
      const dueWrong = due.filter(q => this.card(q.id).box === 1);
      const fresh = pool.filter(q => this.card(q.id).box === 0);
      let pick;
      if (dueWrong.length) pick = rnd(dueWrong);                        // 1) 기한이 된 '틀린 문제'가 최우선
      else if (fresh.length && (!due.length || Math.random() < 0.6)) pick = rnd(fresh); // 2) 새 문제를 꾸준히 섞기
      else if (due.length) {                                             // 3) 기한이 된 복습 카드(낮은 상자부터)
        const minBox = Math.min(...due.map(q => this.card(q.id).box));
        pick = rnd(due.filter(q => this.card(q.id).box === minBox));
      } else pick = pool.slice().sort((x, y) => this.card(x.id).due - this.card(y.id).due)[0]; // 4) 가장 가까운 카드
      this.lastId = pick.id;
      return pick;
    }
    record(q, ok) {
      const c = this.card(q.id);
      // 처음 보자마자 맞히면 바로 3번 상자(한참 뒤 확인), 틀리면 1번 상자(곧 다시)
      c.box = ok ? (c.box === 0 ? 3 : Math.min(5, c.box + 1)) : 1;
      c.due = this.turn + INTERVAL[c.box];
      ok ? c.right++ : c.wrong++;
      this.cards[q.id] = c;
      Store.save(this.key, { turn: this.turn, cards: this.cards });
    }
    boxes() {
      const b = [0, 0, 0, 0, 0, 0];
      this.bank.forEach(q => b[this.card(q.id).box]++);
      return b; // b[0]=안 본 문제, b[1..5]
    }
    reviewList() { return this.bank.filter(q => this.card(q.id).box === 1); }
    reset() { this.turn = 0; this.cards = {}; Store.clear(this.key); }
  }

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  function shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // 문제 팝업
  function showQuiz(q, opts) {
    opts = opts || {};
    return new Promise(resolve => {
      const back = el("div", "quiz-back");
      const box = el("div", "quiz-box");
      if (opts.title) box.appendChild(el("div", "quiz-title", opts.title));
      box.appendChild(el("div", "quiz-subject", q.s));
      box.appendChild(el("div", "quiz-q", q.q));
      const list = el("div", "quiz-choices");
      const order = shuffle(q.c.map((t, i) => i));
      let answered = false;
      order.forEach(i => {
        const b = el("button", "quiz-choice", q.c[i]);
        b.onclick = () => {
          if (answered) return;
          answered = true;
          const ok = i === q.a;
          [...list.children].forEach(x => (x.disabled = true));
          b.classList.add(ok ? "right" : "wrong");
          list.children[order.indexOf(q.a)].classList.add("right");
          const fb = el("div", "quiz-feedback " + (ok ? "ok" : "no"),
            (ok ? (opts.okText || "정답!") : (opts.noText || "아쉬워요! 이 문제는 복습 상자에 들어가요.")) +
            (q.e ? `<div class="quiz-explain">💡 ${q.e}</div>` : ""));
          box.appendChild(fb);
          const go = el("button", "btn primary quiz-next", "계속하기");
          go.onclick = () => { back.remove(); resolve(ok); };
          box.appendChild(go);
          go.focus();
        };
        list.appendChild(b);
      });
      box.appendChild(list);
      back.appendChild(box);
      document.body.appendChild(back);
    });
  }

  function toast(msg) {
    const t = el("div", "toast", msg);
    document.body.appendChild(t);
    setTimeout(() => t.classList.add("show"), 10);
    setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 300); }, 1800);
  }

  function renderBoxes(container, engine) {
    const b = engine.boxes();
    const names = ["새 문제", "📦1 복습", "📦2", "📦3", "📦4", "⭐마스터"];
    container.innerHTML = b.map((n, i) =>
      `<div class="srs-box b${i}"><div class="srs-n">${n}</div><div class="srs-l">${names[i]}</div></div>`).join("");
  }

  // 방이 열려 있는 동안 TV 컴퓨터 화면이 꺼지거나 잠들지 않게 (지원하는 브라우저만 · 탭을 다시 보면 다시 요청)
  const KeepAwake = { want: false, lock: null,
    async on() { this.want = true; try { if (!this.lock && navigator.wakeLock && document.visibilityState === "visible") { this.lock = await navigator.wakeLock.request("screen"); this.lock.addEventListener("release", () => { this.lock = null; }); } } catch (e) {} },
    off() { this.want = false; try { if (this.lock) this.lock.release(); } catch (e) {} this.lock = null; } };
  document.addEventListener("visibilitychange", () => { if (KeepAwake.want && document.visibilityState === "visible") KeepAwake.on(); });
  window.KeepAwake = KeepAwake;

  // 📊 학급 결과: 오늘 것은 class:results, 지난날은 class:history 에 하루 요약으로 쌓음 (최대 120일·약 1.2MB까지 — 넘으면 오래된 날부터 · 선생님 컴퓨터에만)
  //   학급 보관함(class:vault)이 저장 공간을 못 쓰게 되지 않도록 크기를 묶어 둠
  //   요약 = 게임별 판 수 · 학생(별명)마다 푼/맞힌 수·게임별 판·과목별·많이 틀린 문제 10개 · 문제별 합계
  const BANK_S = {};
  const qGroup = (q, set) => {
    if (!Object.keys(BANK_S).length) [].concat(window.QUESTION_BANK || [], window.BLANK_BANK || []).forEach(b => { if (b && b.q && b.s) BANK_S[String(b.q).replace(/</g, "＜").replace(/>/g, "＞").trim()] = b.s; });
    const k = String(q || "").trim();
    if (BANK_S[k]) return BANK_S[k];
    const t = String(set || "").replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
    return t && t !== "📘 기본 문제" ? t : "기타";
  };
  const gameOf = r => r.solo ? "solo" : r.raid ? "raid" : r.escape ? "escape" : r.land ? "land" : r.town ? "town" : r.dungeon ? "dungeon" : "race";
  function summarizeDay(R, full) {
    const S = { day: R.day, t: new Date(R.day).getTime() || Date.now(), games: {}, wins: 0, kids: {}, qs: {} };
    (R.races || []).forEach(r => {
      const g = gameOf(r); S.games[g] = (S.games[g] || 0) + 1; if (r.raid && r.win) S.wins++;
      (r.rows || []).forEach(w => {
        const k = S.kids[w.pid] = S.kids[w.pid] || { name: w.name, grade: w.grade, n: 0, right: 0, g: {}, sb: {}, wr: {} };
        k.name = w.name || k.name; k.grade = w.grade || k.grade; k.g[g] = (k.g[g] || 0) + 1;
        const items = Array.isArray(w.items) ? w.items : [];
        if (items.length) items.forEach(it => {
          const q = String(it[1] || ""), a = String(it[2] || ""), ok = !!it[3], ch = String(it[4] || ""), grp = qGroup(q, r.set);
          k.n++; if (ok) k.right++;
          const b = k.sb[grp] = k.sb[grp] || [0, 0]; b[0]++; if (ok) b[1]++;
          const key = q + "‖" + a, qq = S.qs[key] = S.qs[key] || { q, a, grp, n: 0, wrong: 0, w: {} }; qq.n++;
          if (!ok) { qq.wrong++; if (ch) qq.w[ch] = (qq.w[ch] || 0) + 1; const x = k.wr[key] = k.wr[key] || [q, a, 0, "", grp]; x[2]++; if (ch) x[3] = ch; }
        });
        else { k.n += +w.n || 0; k.right += +w.right || 0; }
      });
    });
    Object.values(S.kids).forEach(k => { k.wr = Object.values(k.wr).sort((a, b) => b[2] - a[2]).slice(0, full ? 50 : 8); });
    if (!full) { const top = Object.entries(S.qs).filter(([, q]) => q.wrong > 0).sort((a, b) => b[1].wrong - a[1].wrong).slice(0, 50); S.qs = Object.fromEntries(top); }
    return S;
  }
  function archiveDay(R) {
    if (!R || !R.day || !Array.isArray(R.races) || !R.races.length) return;
    const H = Store.load("class:history", []) || [];
    if (H.some(h => h.day === R.day)) return;
    H.push(summarizeDay(R)); H.sort((a, b) => a.t - b.t);
    while (H.length > 120) H.shift();
    while (H.length > 1 && JSON.stringify(H).length > 1.2e6) H.shift();
    for (let i = 0; i < 60; i++) { try { localStorage.setItem("class:history", JSON.stringify(H)); return; } catch (e) { if (H.length <= 1) return; H.shift(); } }   // 가득 차면 오래된 날부터 버림
  }
  function classResults() {
    const today = new Date().toDateString(); let R = Store.load("class:results", null);
    if (R && R.day !== today) { archiveDay(R); R = null; }
    return R || { day: today, races: [], kids: {}, qs: {} };
  }
  // 💾 학급 백업 (선생님 컴퓨터): 보관함·지난 기록·오늘 결과·문제 세트·설정을 파일 하나로 · 불러오면 합침
  //   자동 백업(크롬·엣지): 한 번 파일을 골라 두면 기록이 바뀔 때마다 그 파일에 다시 씀 (IndexedDB에 파일 손잡이 보관)
  const Backup = (() => {
    const KEYS = ["class:vault", "class:history", "class:results", "class:cfg", "edu:sets", "raid:cfg", "escape:cfg", "land:cfg", "land:cards", "town:cfg", "town:homes"];
    const AT = "class:backupAt", AUTO = "class:autoBackup";
    const raw = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    function make() { const data = {}; KEYS.forEach(k => { const v = raw(k); if (v != null) try { data[k] = JSON.parse(v); } catch (e) {} }); return { kind: "class-backup", v: 1, saved: Date.now(), data }; }
    const sig = () => { let h = 0; const t = KEYS.map(k => raw(k) || "").join("\u0001"); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return t.length + ":" + h; };
    function stats() {
      const V = Store.load("class:vault", {}) || {}, H = Store.load("class:history", []) || [], S = Store.load("edu:sets", []) || [];
      return { nicks: Object.values(V).filter(v => v && v.meta).length, days: H.length, sets: S.length };
    }
    function usage() {   // 이 주소(envan-k.github.io)가 쓰는 저장 공간 — 브라우저 한도는 보통 약 5MB
      let all = 0; const by = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), n = (k.length + (localStorage.getItem(k) || "").length) * 2; all += n; const g = k === "class:vault" ? "vault" : k === "class:history" ? "history" : k.startsWith("edu:") || k.startsWith("class:") || k.startsWith("raid:") || k.startsWith("town:") ? "class" : "players"; by[g] = (by[g] || 0) + n; } } catch (e) {}
      return { all, by, limit: 5 * 1024 * 1024 };
    }
    const fname = () => `학급백업-${new Date().toISOString().slice(0, 10)}.json`;
    function download(obj) {
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj || make())], { type: "application/json" })); a.download = fname();
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      Store.save(AT, Date.now());
    }
    // 불러오기: 지우지 않고 합침 — 같은 별명은 더 최근 것, 지난 기록은 없는 날만, 문제 세트는 없는 것만(같으면 더 최근에 고친 것)
    function merge(d) {
      if (d && d.kind === "class-vault" && d.vault) d = { kind: "class-backup", data: { "class:vault": d.vault } };   // 예전 '보관함 파일'도 받음
      if (!d || d.kind !== "class-backup" || !d.data) throw new Error("학급 백업 파일이 아니에요");
      const D = d.data, n = { nicks: 0, days: 0, sets: 0 };
      if (D["class:vault"] && typeof D["class:vault"] === "object") { const V = Store.load("class:vault", {}) || {};
        for (const [pid, v] of Object.entries(D["class:vault"])) if (v && v.meta && v.meta.id === pid && (!V[pid] || (v.at || 0) > (V[pid].at || 0))) { V[pid] = v; n.nicks++; }
        localStorage.setItem("class:vault", JSON.stringify(V)); }
      if (Array.isArray(D["class:history"])) { const H = Store.load("class:history", []) || [];
        D["class:history"].forEach(h => { if (h && h.day && h.kids && !H.some(x => x.day === h.day)) { H.push(h); n.days++; } });
        H.sort((a, b) => (a.t || 0) - (b.t || 0)); while (H.length > 120) H.shift(); while (H.length > 1 && JSON.stringify(H).length > 1.2e6) H.shift();
        localStorage.setItem("class:history", JSON.stringify(H)); }
      if (Array.isArray(D["edu:sets"])) { const S = Store.load("edu:sets", []) || [];
        D["edu:sets"].forEach(s => { if (!s || !s.id || !Array.isArray(s.qs)) return; const i = S.findIndex(x => x.id === s.id);
          if (i < 0) { S.push(s); n.sets++; } else if ((s.updated || 0) > (S[i].updated || 0)) { S[i] = s; n.sets++; } });
        localStorage.setItem("edu:sets", JSON.stringify(S)); }
      const today = new Date().toDateString(), R = D["class:results"], L = Store.load("class:results", null);
      if (R && R.day === today && (!L || L.day !== today || !(L.races || []).length)) Store.save("class:results", R);
      ["class:cfg", "raid:cfg", "escape:cfg", "land:cfg", "land:cards", "town:cfg", "town:homes"].forEach(k => { if (D[k] != null && raw(k) == null) Store.save(k, D[k]); });
      return n;
    }
    // ── 자동 백업 파일 ──
    const can = () => typeof window.showSaveFilePicker === "function" && typeof indexedDB !== "undefined";
    const idb = (mode, fn) => new Promise((res, rej) => { const o = indexedDB.open("edu-backup", 1); o.onupgradeneeded = () => o.result.createObjectStore("h"); o.onerror = () => rej(o.error);
      o.onsuccess = () => { const tx = o.result.transaction("h", mode), st = tx.objectStore("h"), r = fn(st); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); }; });
    let handle = null, state = "off", lastSig = "", timer = 0; const subs = new Set();
    const emit = () => subs.forEach(f => { try { f(state); } catch (e) {} });
    async function write() {
      if (!handle || state !== "on") return false;
      try { const w = await handle.createWritable(); await w.write(JSON.stringify(make())); await w.close(); lastSig = sig(); Store.save(AUTO, { at: Date.now(), name: handle.name }); return true; }
      catch (e) { state = "need"; emit(); return false; }
    }
    const loop = () => { clearInterval(timer); timer = setInterval(() => { if (state === "on" && sig() !== lastSig) write(); }, 45000); };
    async function init() {   // 페이지가 열릴 때: 전에 고른 파일이 있으면 이어서 (권한이 남아 있으면 바로, 아니면 '다시 켜기' 한 번)
      if (!can()) { state = "nosupport"; emit(); return state; }
      try { handle = await idb("readonly", st => st.get("file")); } catch (e) { handle = null; }
      if (!handle) { state = "off"; emit(); return state; }
      let p = "prompt"; try { p = await handle.queryPermission({ mode: "readwrite" }); } catch (e) {}
      state = p === "granted" ? "on" : "need"; emit(); if (state === "on") { loop(); write(); }
      return state;
    }
    async function turnOn() {   // 단추를 눌렀을 때만 (브라우저가 파일 창·권한 창을 띄움)
      if (!can()) return false;
      try {
        if (handle && state === "need") { if ((await handle.requestPermission({ mode: "readwrite" })) !== "granted") return false; }
        else { handle = await window.showSaveFilePicker({ suggestedName: "학급백업-자동.json", types: [{ description: "학급 백업", accept: { "application/json": [".json"] } }] }); await idb("readwrite", st => st.put(handle, "file")); }
        state = "on"; loop(); const ok = await write(); if (ok) Store.save(AT, Date.now()); emit(); return ok;
      } catch (e) { return false; }
    }
    async function turnOff() { clearInterval(timer); handle = null; state = "off"; try { await idb("readwrite", st => st.delete("file")); } catch (e) {} Store.clear(AUTO); emit(); }
    // 자동 백업이 켜져 있으면 쓸 때마다 '마지막 백업'도 그 시각
    const lastAt = () => Math.max(+Store.load(AT, 0) || 0, +((Store.load(AUTO, null) || {}).at) || 0);
    return { KEYS, make, merge, download, stats, usage, can, init, turnOn, turnOff, write, lastAt, get state() { return state; }, get fileName() { return handle ? handle.name : ""; }, on: f => subs.add(f) };
  })();
  // 받침에 맞는 조사: josa("슬라임", "을", "를") → "슬라임을" (숫자로 끝나면 읽는 소리로)
  const josa = (w, a, b) => { const s = String(w).trim(), ch = s.slice(-1), c = ch.charCodeAt(0);
    const has = c >= 0xAC00 && c <= 0xD7A3 ? (c - 0xAC00) % 28 > 0 : "013678LMNRlmnr".includes(ch); return s + (has ? a : b); };
  window.josa = josa;
  // 📋 결과판·본부가 함께 쓰는 기준: 도움이 필요한 학생(5문제 이상 풀고 정답률 60% 아래) · 많이 틀린 문제(3번 이상 푼 것 먼저)
  const helpKids = kids => Object.entries(kids).map(([pid, k]) => Object.assign({}, k, { pid })).filter(k => k.n >= 5 && k.right / k.n < 0.6).sort((a, b) => a.right / a.n - b.right / b.n);
  const topWrong = (qs, max) => { const all = Object.values(qs).filter(q => q.n > 0 && q.wrong > 0), many = all.filter(q => q.n >= 3); return (many.length ? many : all).sort((a, b) => b.wrong / b.n - a.wrong / a.n || b.wrong - a.wrong).slice(0, max); };
  // 🌳 우리 반 배움 나무: 반 전체가 과목별로 맞힌 문제 수 (지난 기록 + 오늘 · 레이싱·레이드·마을·던전 모두)
  //   선생님 세트 문제는 세트의 과목으로 셈 · 단계 = GROW_TH를 몇 개 넘었나 (0 새싹 ~ 6 황금 열매)
  const GROW_S = ["수학", "과학", "사회", "국어", "영어"], GROW_TH = [10, 40, 100, 200, 400, 700];
  const growLv = n => GROW_TH.filter(t => n >= t).length;
  let growHist = null;   // 지난 기록 몫은 1분 동안 다시 씀 (답할 때마다 큰 기록을 다시 읽지 않게)
  function classGrow() {
    const nm = t => String(t || "").replace(/^[^\p{L}\p{N}]+/u, "").trim(), bySet = {};
    (Store.load("edu:sets", []) || []).forEach(s => { if (s && s.title) bySet[nm(s.title)] = s.subject; });
    const subj = g => GROW_S.includes(g) ? g : GROW_S.includes(bySet[nm(g)]) ? bySet[nm(g)] : null;
    const add = (o, D) => Object.values(D.kids || {}).forEach(k => Object.entries(k.sb || {}).forEach(([g, b]) => { const s = subj(g); if (s) o[s] = (o[s] || 0) + (+b[1] || 0); }));
    const R = classResults();   // 날이 바뀌었으면 어제 것을 지난 기록으로 옮김
    if (!growHist || Date.now() - growHist.at > 60000) { const o = {}; (Store.load("class:history", []) || []).forEach(d => add(o, d)); growHist = { at: Date.now(), v: o }; }
    const out = Object.assign({}, growHist.v);
    if (R && Array.isArray(R.races) && R.races.length) add(out, summarizeDay(R));
    return Object.fromEntries(GROW_S.map(s => [s, out[s] || 0]));
  }
  // 이 별명이 '익힌 문제' 수: 기억 상자(기본 문제 + 선생님 세트마다 따로) 모두에서 한 번 이상 맞혀 올라간 문제
  function learnedCount(ns) {
    let n = 0; if (!ns) return 0;
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!k || !k.startsWith(ns) || !k.endsWith(":srs")) continue;
      const v = Store.load(k, null); if (v && v.cards) Object.values(v.cards).forEach(c => { if (c && c.box >= 2) n++; }); }
    return n;
  }
  // ✏️ 학생이 낸 문제 — 학생 기기 NS+"myq" = [{ id, s, q, c, ok, ans, e, legacy, at, st: draft|sent|picked|no }]
  //   선생님 방(레이싱·레이드·마을·던전)에 들어가면 아직 안 보낸 것을 보냄 → 선생님 컴퓨터 "edu:inbox"
  //   → 📚 문제 세트 화면에서 뽑기/안 뽑기 → 다음에 들어올 때 결과를 알려 줌
  const MyQ = {
    MAX: 10, SUBJ: ["수학", "과학", "사회", "국어", "영어"],
    list: ns => (Store.load(ns + "myq", []) || []).filter(x => x && x.id),
    save: (ns, a) => Store.save(ns + "myq", a.slice(-30)),
    send(ns, out) {   // 학생: 방에 들어가면
      if (!ns) return; const a = MyQ.list(ns), drafts = a.filter(x => x.st === "draft"), sent = a.filter(x => x.st === "sent");
      if (!drafts.length && !sent.length) return;
      out({ t: "myq", qs: drafts.slice(0, MyQ.MAX).map(x => ({ id: x.id, s: x.s, q: x.q, c: x.c, ok: x.ok, ans: x.ans, e: x.e, legacy: !!x.legacy })), ask: sent.map(x => x.id).slice(0, 30) });
    },
    done(ns, d) {   // 학생: 선생님 답장 → 보냄 · 뽑힘 표시
      if (!ns || !d) return; const a = MyQ.list(ns), got = new Set(Array.isArray(d.got) ? d.got : []), st = d.st && typeof d.st === "object" ? d.st : {}; let ch = 0, picked = 0;
      a.forEach(x => { if (x.st === "draft" && got.has(x.id)) { x.st = "sent"; ch++; } const s = st[x.id]; if ((s === "picked" || s === "no") && x.st !== s) { x.st = s; ch++; if (s === "picked") picked++; } });
      if (ch) MyQ.save(ns, a);
      if (picked) setTimeout(() => toast(`✅ 내가 낸 문제 ${picked}개가 우리 반 문제로 뽑혔어요!`), 1500);
    },
    take(d, k) {   // 선생님 컴퓨터: 받은 문제를 우체통에 넣고 답장
      const T = x => String(x ?? "").trim(), pid = T(k && k.pid).slice(0, 40), got = [], st = {};
      if (!pid || !window.QF) return { t: "myqok", got, st };
      const box = Store.load("edu:inbox", []) || [];
      (Array.isArray(d.qs) ? d.qs : []).slice(0, MyQ.MAX).forEach(x => {
        const id = T(x && x.id).slice(0, 24); if (!id) return;
        if (!box.some(b => b.pid === pid && b.qid === id)) {
          const q = window.QF.norm({ q: x.q, c: Array.isArray(x.c) ? x.c.map(T) : [], ok: Array.isArray(x.ok) ? x.ok : [], ans: x.ans, e: x.e, legacy: !!x.legacy });
          if (window.QF.check(q)) return;   // 고장 난 문제는 받지 않음 (학생 기기에는 '보낼 준비'로 남음)
          box.push({ pid, qid: id, by: T(k.name).slice(0, 24), s: MyQ.SUBJ.includes(x.s) ? x.s : "기타", q: window.QF.pack(q), at: Date.now(), st: "new" });
        }
        got.push(id);
      });
      (Array.isArray(d.ask) ? d.ask : []).concat(got).forEach(id => { const b = box.find(b => b.pid === pid && b.qid === String(id)); if (b && (b.st === "picked" || b.st === "no")) st[b.qid] = b.st; });
      while (box.length > 300) { const i = box.findIndex(b => b.st !== "new"); box.splice(i >= 0 ? i : 0, 1); }
      try { localStorage.setItem("edu:inbox", JSON.stringify(box)); } catch (e) {}
      return { t: "myqok", got, st };
    }
  };
  // 🐢 느린 기기면 화질을 저절로 낮춤 (약 2초 평균이 30fps 아래면 한 단계씩, 두 단계까지) — 마을·던전·방탈출·레이드 TV
  //   1단계: 빛 번짐 끄고 해상도 조금 · 2단계: 그림자 끄고 해상도 더 (레이싱은 자기 방식 그대로)
  function AutoQuality(o) {
    let acc = 0, n = 0, lv = 2, pr = o.renderer.getPixelRatio();
    function lower() {
      lv--;
      if (lv === 1) { if (o.bloom) o.bloom.enabled = false; pr = Math.max(1, pr * 0.8); }
      else { pr = Math.min(pr, 0.85); o.scene.traverse(x => { if (x.isLight && x.castShadow) x.castShadow = false; }); }
      o.renderer.setPixelRatio(pr); if (o.composer && o.composer.setPixelRatio) o.composer.setPixelRatio(pr); if (o.resize) o.resize();
    }
    return { tick(raw) { if (lv <= 0 || !(raw > 0) || raw >= 0.25 || document.visibilityState !== "visible") return; acc += raw; if (++n >= 120) { if (acc / n > 1 / 30) lower(); acc = n = 0; } },
      lower, get level() { return lv; } };
  }
  // 🔊 문제 읽어 주기 (마을·던전·방탈출 — 레이싱·레이드는 자기 것) · Say.q({ q, b, play })
  const Say = {
    ok: "speechSynthesis" in window, voice: null,
    init() { if (!this.ok || this.inited) return; this.inited = true; const pick = () => { this.voice = speechSynthesis.getVoices().find(v => /^ko/i.test(v.lang)) || null; }; pick(); speechSynthesis.onvoiceschanged = pick; },
    say(text, slow) { if (!this.ok || !text) return; this.init(); speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = "ko-KR"; if (this.voice) u.voice = this.voice; u.rate = slow ? 0.9 : 1; speechSynthesis.speak(u); },
    text(Q) { const q = Q && Q.q; if (!q) return ""; const t = s => String(s || "").replace(/<[^>]*>/g, "").replace(/\(\s*\)/g, " 빈칸 ");
      return Q.play === "pop" && Q.b ? `${t(Q.b.stem)} ` + Q.b.opts.map((o, i) => `${i + 1}번, ${t(q.c[o])}.`).join(" ") : t(q.q); },
    q(Q, slow) { this.say(this.text(Q), slow); },
    stop() { if (this.ok) speechSynthesis.cancel(); }
  };
  // 🚫 학생 내보내기 (수업 방 TV 공용) — 왼쪽 아래 「👥」 단추 → 목록에서 내보내기 · 다시 받기
  //   Kick.mount({ show(), list() → [{pid,name}], kicked() → [{pid,name}], kick(pid), unkick(pid) })
  const Kick = {
    mount(o) {
      this.o = o; if (this.b) return;
      const st = document.createElement("style");
      st.textContent = `.kfab{position:fixed;left:10px;bottom:10px;z-index:60;font:inherit;font-weight:800;font-size:.85rem;border:1px solid rgba(0,0,0,.15);background:rgba(255,255,255,.92);color:#1f2430;border-radius:999px;padding:6px 12px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.15)}
.kbg{position:fixed;inset:0;z-index:70;background:rgba(10,14,24,.55);display:grid;place-items:center;padding:16px}
.kbox{background:#fff;color:#1f2430;border-radius:18px;padding:16px;width:min(440px,100%);max-height:80vh;overflow:auto;font-family:inherit}
.kbox h3{margin:0 0 4px}.kbox p{margin:0 0 10px;color:#5b6475;font-size:.88rem}
.krow{display:flex;align-items:center;gap:8px;padding:7px 0;border-top:1px solid #e3e8f0;font-weight:700}.krow span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kbox button{font:inherit;font-weight:800;border:1px solid #d5dbe6;background:#f3f5f9;color:#1f2430;border-radius:10px;padding:5px 10px;cursor:pointer}
.kbox button.kx{background:#fde8e8;border-color:#f3b9b9;color:#a32020}`;
      document.head.appendChild(st);
      const b = this.b = document.createElement("button"); b.className = "kfab"; b.title = "학생 관리 · 내보내기"; b.hidden = true; document.body.appendChild(b);
      b.onclick = () => this.open();
      setInterval(() => { const on = !!(this.o && this.o.show()); b.hidden = !on || document.body.classList.contains("tv"); if (on) b.textContent = "👥 " + this.o.list().length; }, 1000);
    },
    open() {
      const o = this.o, e = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
      let bg = document.querySelector(".kbg"); if (!bg) { bg = document.createElement("div"); bg.className = "kbg"; document.body.appendChild(bg); bg.onclick = ev => { if (ev.target === bg) bg.remove(); }; }
      const L = o.list(), K = o.kicked();
      bg.innerHTML = `<div class="kbox"><h3>👥 들어온 학생 ${L.length}명</h3><p>장난으로 들어온 별명이나 한 사람이 두 번 들어온 경우 내보낼 수 있어요. 내보낸 학생은 이 방이 열려 있는 동안 다시 들어오지 못해요.</p>
        ${L.map(k => `<div class="krow"><span>${e(k.name)}</span><button class="kx" data-k="${e(k.pid)}">🚫 내보내기</button></div>`).join("") || `<p>아직 아무도 없어요.</p>`}
        ${K.length ? `<h3 style="margin-top:12px">🚫 내보낸 학생</h3>` + K.map(k => `<div class="krow"><span>${e(k.name)}</span><button data-u="${e(k.pid)}">↩️ 다시 받기</button></div>`).join("") : ""}
        <p style="text-align:right;margin:12px 0 0"><button id="kClose">닫기</button></p></div>`;
      bg.querySelector("#kClose").onclick = () => bg.remove();
      bg.querySelectorAll("[data-k]").forEach(x => x.onclick = async () => { const k = L.find(y => y.pid === x.dataset.k); if (!await ask(`「${k ? k.name : ""}」 학생을 이 방에서 내보낼까요?`)) return; o.kick(x.dataset.k); setTimeout(() => this.open(), 400); });
      bg.querySelectorAll("[data-u]").forEach(x => x.onclick = () => { o.unkick(x.dataset.u); this.open(); });
    }
  };
  // 🗓️ 오늘 수업 순서 (본부에서 정함 → TV 끝 화면 「▶ 다음 순서」 → 같은 방 번호로 학생들이 함께 옮겨 감)
  //   edu:plan = { day, cur, steps: [{ k: "race"|"raid"|"town"|"escape"|"land", set, applied }] }
  const Plan = {
    KEY: "edu:plan",
    G: { race: ["🏁", "레이싱", "teacher/class.html", "racer", "class:code"], raid: ["🐉", "레이드", "teacher/raid-tv.html", "raid", "raid:code"],
         town: ["🏡", "마을", "play/village.html", "town", "town:code"], escape: ["🔐", "방탈출", "teacher/escape-tv.html", "escape", "escape:code"], land: ["🏝️", "탐정 섬", "teacher/land-tv.html", "land", "land:code"] },
    get() { const p = Store.load(this.KEY, null); return p && p.day === new Date().toDateString() && Array.isArray(p.steps) && p.steps.length ? p : null; },
    save(p) { p.day = new Date().toDateString(); Store.save(this.KEY, p); },
    name(k) { const g = this.G[k]; return g ? g[0] + " " + g[1] : ""; },
    mine(k) { const p = this.get(); return p && p.steps[p.cur] && p.steps[p.cur].k === k ? p : null; },
    // TV가 열릴 때 한 번: 이 순서에서 고른 문제 세트를 미리 골라 둠
    take(k, cfg) { const p = this.mine(k); if (!p) return; const st = p.steps[p.cur]; if (st.applied) return; st.applied = true; this.save(p); cfg.set = st.set || "none"; return cfg.set; },
    nextOf(k) { const p = this.mine(k); return p ? p.steps[p.cur + 1] || null : null; },
    btn(k, cls) { const nx = this.nextOf(k); return nx ? `<button class="${cls || "btn primary big"}" id="planNext">▶ 다음 순서: ${this.name(nx.k)}</button>` : ""; },
    bind(k, code, cast, stop) { document.querySelectorAll('[id="planNext"]').forEach(b => b.onclick = () => this.go(k, code(), cast, stop)); },   // 진행판·결과 창 둘 다
    async go(k, code, cast, stop) {
      const p = this.mine(k), nx = p && p.steps[p.cur + 1]; if (!nx || !code) return;
      if (!await ask(`학생들과 함께 다음 순서 「${this.name(nx.k)}」으로 옮길까요?\n같은 방 번호 ${code}로 이어져요.`) || this.mine(k)?.steps[p.cur + 1]?.k !== nx.k) return;
      p.cur++; nx.applied = false; this.save(p);
      try { cast({ t: "next", go: this.G[nx.k][3], room: code, name: this.name(nx.k) }); } catch (e) {}
      Object.values(this.G).forEach(g => sessionStorage.removeItem(g[4])); sessionStorage.setItem(this.G[nx.k][4], code);
      setTimeout(() => { try { stop && stop(); } catch (e) {} window.name = "baeum-" + nx.k; location.href = new URL("../" + this.G[nx.k][2], location.href).href; }, 700);
    },
    // 학생 화면: {t:"next"}를 받으면 잠깐 알려 주고 포트폴리오 → 다음 활동 (방이 열릴 때까지 다시 시도하게 표시)
    follow(d, stop) {
      const code = String(d.room || "").replace(/\D/g, "").slice(0, 4), go = String(d.go || "").replace(/[^a-z]/g, ""); if (code.length !== 4 || !go) return;
      try { stop && stop(); } catch (e) {}
      const RK = { escape: ["esc:room", code], land: ["land:room", code], raid: ["raid:room", code], town: ["town:room", code], racer: ["demo-racer:retry", "1"] }[go]; if (RK) sessionStorage.setItem(RK[0], RK[1]);
      const o = document.createElement("div"); o.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(15,20,35,.88);color:#fff;display:grid;place-items:center;text-align:center;font:800 1.4rem/1.5 system-ui,sans-serif;padding:20px";
      o.innerHTML = `<div><div style="font-size:3.4rem">▶</div>다음 활동으로 함께 가요!<br><span style="font-size:1.8rem">${String(d.name || "").replace(/[<>&]/g, "")}</span><div style="font-size:.95rem;opacity:.8;margin-top:8px">잠깐만 기다려 주세요…</div></div>`;
      document.body.appendChild(o);
      setTimeout(() => { location.href = new URL("../?room=" + code + "&go=" + go, location.href).href; }, 2500);
    }
  };
  // 💬 확인 창 — 브라우저의 confirm/alert는 앱 안 브라우저에서 막히고 게임을 멈추게 해서, 화면 안에 직접 띄워요
  //   await Game.ask("지울까요?") → true/false · Game.tell("알림") · Game.copyBox("주소를 복사하세요", 글)
  let askOff = null;
  function box(msg, o) {
    o = o || {}; if (askOff) askOff(false);
    return new Promise(done => {
      const d = document.createElement("dialog");
      if (!document.getElementById("askCss")) { const st = document.createElement("style"); st.id = "askCss"; st.textContent = `.askd{border:0;border-radius:18px;padding:18px;width:min(420px,calc(100vw - 32px));box-sizing:border-box;max-height:calc(100vh - 32px);overflow:auto;background:#fff;color:#1f2430;box-shadow:0 12px 40px rgba(0,0,0,.35);font-family:inherit;margin:auto}
.askd::backdrop{background:rgba(10,14,28,.5)}.askd p{margin:0 0 14px;font-size:1.05rem;line-height:1.55;font-weight:700;white-space:pre-line;word-break:keep-all;overflow-wrap:anywhere;text-align:left}
.askd textarea{width:100%;box-sizing:border-box;font:inherit;font-size:.95rem;min-height:84px;border:1px solid #c9cfdb;border-radius:10px;padding:8px;margin:0 0 14px;background:#fff;color:#1f2430}
.askd .ab{display:flex;gap:8px;justify-content:flex-end}.askd button{font:inherit;font-weight:900;font-size:1rem;border:0;border-radius:12px;padding:11px 18px;min-height:44px;cursor:pointer;background:#e6eaf2;color:#1f2430}.askd button.y{background:#2f6fdf;color:#fff}.askd button:focus-visible{outline:3px solid #f5a623;outline-offset:2px}`; document.head.appendChild(st); }
      d.className = "askd"; const p = document.createElement("p"); p.textContent = msg; d.appendChild(p);
      if (o.text != null) { const t = document.createElement("textarea"); t.readOnly = true; t.value = o.text; d.appendChild(t); t.onfocus = () => t.select(); }
      const row = document.createElement("div"); row.className = "ab"; d.appendChild(row);
      const end = v => { if (askOff !== end) return; askOff = null; try { d.close(); } catch (e) {} d.remove(); done(v); };
      askOff = end;
      const bt = (t, v, c) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.className = c; b.onclick = e => { e.stopPropagation(); end(v); }; row.appendChild(b); return b; };
      if (!o.one) bt("취소", false, "n");
      const y = bt("확인", true, "y");
      d.addEventListener("cancel", e => { e.preventDefault(); end(false); });
      ["keydown", "keyup", "pointerdown", "click", "touchstart"].forEach(k => d.addEventListener(k, e => e.stopPropagation()));   // 뒤의 게임이 움직이지 않게
      document.body.appendChild(d);
      if (d.showModal) d.showModal(); else { d.setAttribute("open", ""); d.style.cssText = "position:fixed;inset:0;height:fit-content;z-index:99999"; }
      const t = d.querySelector("textarea"); (t || y).focus();
    });
  }
  const ask = msg => box(msg), tell = msg => box(msg, { one: true }), copyBox = (msg, text) => box(msg, { one: true, text });

  window.Game = { ask, tell, copyBox, Plan, Kick, Say, AutoQuality, MyQ, GROW_S, GROW_TH, growLv, classGrow, learnedCount, helpKids, topWrong, Store, QuizEngine, showQuiz, toast, renderBoxes, shuffle, el, classResults, archiveDay, summarizeDay, qGroup, Backup };
})();
