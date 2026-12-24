/*
 * 🏝️ 탐정 섬 — 가짜 카드 찾기 + 땅 넓히기의 규칙 (선생님 TV · 학생 화면 미리 보기가 함께 씀 · 화면 그리기는 없음)
 *
 *  카드 만들기: 문제 세트의 문항에서 진짜 카드(문제 + 맞는 답)와 가짜 카드(문제 + 틀린 보기)를 저절로 만들어요. O/X 문항은 문장 그대로 카드가 돼요.
 *   🌱 쉬운 도전 = 카드 3장 → 가짜를 찾으면 1칸
 *   🔥 어려운 도전 = 카드 4장(1·2학년은 3장) → 가짜를 찾고, 진짜 답까지 고치면 3칸 (가짜만 찾으면 1칸)
 *  정하기: 모둠 친구 모두가 같은 것을 고르면 바로 · 20초 뒤에는 절반이 넘으면 · 60초 뒤에는 가장 많이 고른 것
 *  땅: 우리 땅 옆의 빈 땅에만 도전할 수 있어요. 다른 모둠 땅은 빼앗지 않아요. 옆에 빈 땅이 하나도 없으면 아무 빈 땅이나 돼요.
 */
(function () {
  const QF = window.QF, WAIT_MAJ = 20, WAIT_TOP = 60, REST = 4;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // ── 카드 ──
  // 보기를 함께 봐야 뜻이 통하는 문제(다음 중 · 가장 · 아닌 것 …)는 카드에 보기도 보여 줘요
  const NEEDS = /다음 중|보기|가장|아닌|않은|어느 (것|쪽|문장|낱말)|[둘셋넷] 중|틀린|잘못/;
  const NEG = /(아닌|않은|않는|틀린|잘못된|없는|어긋나는) [^\n]{0,12}\?\s*$/;
  const choices = q => q.c.filter(Boolean);
  const face = (q, a) => { const o = { q: q.q, a }; if (a && NEEDS.test(q.q)) o.opts = choices(q); return o; };
  const textLen = c => c.q.length + (c.a || "").length + (c.opts ? c.opts.join("").length : 0);
  // items: QF.norm을 거친 문항들 (id 있음) → { fakes, trues }
  //  "아닌 것은?" 꼴은 카드로 만들면 진짜·가짜가 거꾸로 읽혀서 뺌 (빼면 모자라는 작은 세트에서만 그대로 씀)
  function deck(items, grade) {
    const D = build(items, grade, true); return playable(D) ? D : build(items, grade, false);
  }
  function build(items, grade, noNeg) {
    const g = String(grade || ""), fit = items.filter(q => !q.g || !g || q.g.includes(g)), src = fit.length >= 12 ? fit : items;
    const fakes = [], trues = [];
    src.forEach(q => {
      const k = QF.kind(q);
      if (k === "blank") { const a = QF.answers(q)[0]; if (a) trues.push({ id: q.id, card: { q: q.q, a } }); return; }
      if (noNeg && k !== "ox" && NEG.test(q.q)) return;
      const f = QF.filled(q), ok = f.filter(i => q.ok.includes(i)), no = f.filter(i => !q.ok.includes(i));
      if (!ok.length || !no.length) return;
      if (k === "ox") { if (q.c[ok[0]].toUpperCase() === "O") trues.push({ id: q.id, card: { q: q.q, a: "" } }); else fakes.push({ id: q.id, q, ox: true }); return; }
      ok.forEach(i => trues.push({ id: q.id, card: face(q, q.c[i]) }));
      fakes.push({ id: q.id, q, ok: ok.map(i => q.c[i]), no: no.map(i => q.c[i]) });
    });
    const short = trues.filter(t => textLen(t.card) <= 70);
    return { fakes, trues: short.length >= 12 ? short : trues, size: new Set([...fakes, ...trues].map(x => x.id)).size };
  }
  const playable = D => D.fakes.length >= 4 && D.size >= 6;
  const nCards = (hard, grade) => hard && +grade > 2 ? 4 : 3;

  // 도전 하나 만들기 · T.seen { id: 나온 횟수 } · T.again [{ id, at }] (틀린 가짜는 세 번 뒤에 다시)
  //  mine = 학생이 만든 카드 [{ id, tru, fake, by, nick }] 가운데 이 모둠이 만들지 않은 것 (🌱에만)
  function makeCh(D, T, hard, grade, mine) {
    T.n = (T.n || 0) + 1; T.seen = T.seen || {}; T.again = T.again || [];
    let fk = null, back = false;
    const least = L => { const m = Math.min(...L.map(x => T.seen[x.id] || 0)); return pick(L.filter(x => (T.seen[x.id] || 0) === m)); };
    const M = hard ? [] : (mine || []).filter(m => !T.seen[m.id]);
    if (M.length && Math.random() < 0.6) { const m = pick(M); fk = { id: m.id, made: m, card: { q: m.fake, a: "" }, tru: m.tru, e: "" }; }
    else {
      const usable = D.fakes.filter(f => !hard || (!f.ox && f.no.length >= 2)), pool = usable.length ? usable : D.fakes;
      const due = T.again.find(x => T.n - x.at >= 3 && pool.some(f => f.id === x.id));
      const f = due ? pool.find(x => x.id === due.id) : least(pool); if (due) { T.again.splice(T.again.indexOf(due), 1); back = true; }
      const wrong = f.ox ? "" : pick(f.no);
      fk = { id: f.id, item: f.q, card: f.ox ? { q: f.q.q, a: "" } : face(f.q, wrong), wrong, tru: f.ox ? "" : f.ok[0], e: f.q.e || "", ox: !!f.ox };
      if (hard && !f.ox) { const others = shuffle(f.no.filter(x => x !== wrong)).slice(0, 2); if (others.length) { fk.fix = shuffle([fk.tru, ...others]); fk.fixOk = fk.fix.indexOf(fk.tru); } }
    }
    T.seen[fk.id] = (T.seen[fk.id] || 0) + 1;
    // 진짜 카드: 같은 문항·같은 문제 글은 빼고, 이 모둠이 덜 본 것부터
    const cards = [], used = new Set([fk.id]), txt = new Set([fk.card.q]);
    T.tseen = T.tseen || {};
    let P = shuffle(D.trues.filter(t => !used.has(t.id)));
    if (fk.made) P = shuffle((mine || []).filter(m => m.id !== fk.id).map(m => ({ id: m.id, card: { q: m.tru, a: "" } }))).slice(0, 2).concat(P);
    else P.sort((a, b) => (T.tseen[a.id] || 0) - (T.tseen[b.id] || 0));
    for (const t of P) { if (cards.length >= nCards(hard, grade) - 1) break; if (used.has(t.id) || txt.has(t.card.q)) continue; used.add(t.id); txt.add(t.card.q); T.tseen[t.id] = (T.tseen[t.id] || 0) + 1; cards.push(Object.assign({}, t.card)); }
    const at = Math.floor(Math.random() * (cards.length + 1)); cards.splice(at, 0, Object.assign({}, fk.card));
    return { cards, at, fk, back, hard: !!hard };
  }

  // ── 모둠이 함께 정하기: votes { pid: 번호 }, live 살아 있는 친구들, el 지난 초, me 누른 친구 ──
  function tally(votes, live, el, me) {
    const n = {}; let cnt = 0; live.forEach(p => { if (votes[p] != null) { cnt++; n[votes[p]] = (n[votes[p]] || 0) + 1; } });
    const top = Math.max(0, ...Object.values(n)), tops = Object.keys(n).filter(k => n[k] === top).map(Number);
    if (!cnt) return { ready: false, cnt, why: "none" };
    if (cnt === live.length && tops.length === 1 && top === cnt) return { ready: true, v: tops[0], cnt, why: "all" };
    if (el >= WAIT_MAJ && top > live.length / 2) return { ready: true, v: tops[0], cnt, why: "major" };
    if (el >= WAIT_TOP) return { ready: true, v: me != null && tops.includes(votes[me]) ? votes[me] : tops[0], cnt, why: "top" };
    return { ready: false, cnt, why: cnt < live.length ? "wait" : "split" };
  }

  // ── 땅 (육각형 칸, 축 좌표) ──
  const DIR = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]], S = 1.7;
  const xz = ([q, r]) => [S * Math.sqrt(3) * (q + r / 2), S * 1.5 * r];
  const key = (q, r) => q + "," + r;
  function island(n, seed) {   // 가운데에서 바깥으로 자라는 섬 → 언제나 한 덩어리, 바닷가는 들쭉날쭉
    let s = seed >>> 0 || 1; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    const out = [], seen = new Set(["0,0"]), edge = [{ c: [0, 0], d: 0 }];
    while (out.length < n) { edge.sort((a, b) => a.d - b.d); const { c } = edge.shift(); out.push(c);
      DIR.forEach(([dq, dr]) => { const m = [c[0] + dq, c[1] + dr], k = key(...m); if (seen.has(k)) return; seen.add(k); const [x, z] = xz(m); edge.push({ c: m, d: Math.hypot(x, z) + rnd() * S * 1.6 }); }); }
    return out;
  }
  const indexOf = cells => new Map(cells.map((c, i) => [key(...c), i]));
  const near = (cells, ix, i) => DIR.map(([a, b]) => ix.get(key(cells[i][0] + a, cells[i][1] + b))).filter(x => x != null);
  function tileAt(ix, x, z) {   // 걷는 자리 → 칸 번호 (바다면 -1)
    const r = z / (S * 1.5), q = x / (S * Math.sqrt(3)) - r / 2; let a = Math.round(q), c = Math.round(r), b = Math.round(-q - r);
    const da = Math.abs(a - q), dc = Math.abs(c - r), db = Math.abs(b + q + r); if (da > dc && da > db) a = -c - b; else if (dc > db) c = -a - b;
    const i = ix.get(key(a, c)); return i == null ? -1 : i;
  }
  const sizeFor = (teams, min) => Math.max(19, Math.min(150, Math.round(teams * (min * 1.4 + 1))));

  // 어느 칸에 도전할 수 있나 (학생 화면의 안내 표시에도 씀)
  function openTiles(cells, ix, own, res, tid) {
    const free = i => !own[i] && !res[i], out = [];
    cells.forEach((c, i) => { if (free(i) && near(cells, ix, i).some(j => own[j] === tid)) out.push(i); });
    if (out.length) return out;
    // 옆이 모두 막혔으면: 다른 친구들이 도전 중인 옆 칸도 없을 때만 아무 빈 땅이나
    return cells.map((c, i) => i).filter(free);
  }

  // ── 한 판 (TV가 맡음) ──
  class Land {
    constructor(o) {   // { deck, grade, min, live(pid), mine: () => [학생 카드], seed }
      Object.assign(this, { deck: o.deck, grade: o.grade, live: o.live, mine: o.mine || (() => []), T: new Map(), t: 0, uid: 0, full: false, fooled: {} });
      this.seed = o.seed || Math.floor(Math.random() * 1e9); this.cells = island(sizeFor(o.teams.length, o.min), this.seed); this.ix = indexOf(this.cells);
      this.own = this.cells.map(() => 0); this.res = this.cells.map(() => 0); this.homes = {};
      const R = Math.max(...this.cells.map(c => Math.hypot(...xz(c))));
      o.teams.forEach((t, i) => { const a = i / o.teams.length * Math.PI * 2 + 0.3, r = o.teams.length === 1 ? 0 : R * 0.68; this.addTeam(t, [Math.cos(a) * r, Math.sin(a) * r]); });
    }
    // TV를 새로 고쳐도 이어 가게: 담아 두기 · 되살리기 (teams는 TV의 모둠 — members 배열을 함께 씀)
    dump() { const { seed, cells, own, res, homes, t, uid, full, fooled } = this; return { seed, cells, own, res, homes, t, uid, full, fooled, T: [...this.T.values()].map(s => Object.assign({}, s, { t: undefined })) }; }
    static load(d, o) {
      const l = Object.assign(Object.create(Land.prototype), d, { deck: o.deck, grade: o.grade, live: o.live, mine: o.mine || (() => []), ix: indexOf(d.cells), T: new Map() });
      d.T.forEach(s => { const t = o.teams.find(x => x.id === s.id); if (t) l.T.set(s.id, Object.assign({}, s, { t })); }); return l;
    }
    near(i) { return near(this.cells, this.ix, i); }
    addTeam(t, at) {   // t = { id, members } (members는 TV의 모둠과 같은 배열을 함께 씀)
      const free = this.cells.map((c, i) => i).filter(i => !this.own[i] && !this.res[i]); if (!free.length) return null;
      const homes = Object.values(this.homes).map(h => xz(this.cells[h]));
      const score = i => { const [x, z] = xz(this.cells[i]); return at ? -Math.hypot(x - at[0], z - at[1]) : Math.min(99, ...homes.map(h => Math.hypot(x - h[0], z - h[1]))) + this.near(i).filter(j => !this.own[j]).length * 1.5; };
      const h = free.sort((a, b) => score(b) - score(a))[0];
      this.own[h] = t.id; this.homes[t.id] = h; const S0 = { t, id: t.id, ch: null, rest: 0, win: 0, tries: 0, best: 0 }; this.T.set(t.id, S0); return S0;
    }
    count(tid) { return this.own.reduce((a, o) => a + (o === tid ? 1 : 0), 0); }
    get left() { return this.own.filter(o => !o).length; }
    open(tid) { return openTiles(this.cells, this.ix, this.own, this.res, tid); }
    tick(dt) { this.t += dt; const out = [];
      for (const s of this.T.values()) if (s.ch && s.ch.step !== "done" && !s.t.members.some(this.live)) { this.res[s.ch.tile] = 0; s.ch = null; out.push(s.id); }   // 모두 자리를 비우면 도전을 거둠
      return out; }
    try(tid, tile, hard) {
      const s = this.T.get(tid); if (!s || this.full) return "end";
      if (s.ch && s.ch.step !== "done") return "busy"; if (this.t < s.rest) return "rest";
      tile = +tile; if (!(tile >= 0 && tile < this.cells.length) || !this.open(tid).includes(tile)) return "no";
      const mine = this.mine().filter(m => !s.t.members.includes(m.by));
      s.ch = Object.assign(makeCh(this.deck, s, hard, this.grade, mine), { id: ++this.uid, tile, step: "find", votes: {}, votes1: null, t0: this.t, out: null }); s.tries++;
      this.res[tile] = tid; return "ok";
    }
    vote(tid, pid, id, v) {
      const s = this.T.get(tid), c = s && s.ch; if (!c || c.id !== +id || c.step === "done" || !s.t.members.includes(pid)) return false;
      const n = c.step === "find" ? c.cards.length : c.fk.fix.length; v = +v; if (!(Number.isInteger(v) && v >= 0 && v < n)) return false;
      c.votes[pid] = v; return true;
    }
    tally(s, me) { return tally(s.ch.votes, s.t.members.filter(this.live), this.t - s.ch.t0, me); }
    // 「이걸로 정하기」 → null(아직) | { step, ok, tiles, recs, done }
    decide(tid, pid, id, step) {
      const s = this.T.get(tid), c = s && s.ch; if (!c || c.id !== +id || c.step !== step || c.step === "done") return null;
      const y = this.tally(s, pid); if (!y.ready) return null;
      if (c.step === "find") {
        const ok = y.v === c.at; c.pick = y.v; c.votes1 = c.votes;
        if (ok && c.fk.fix) { c.step = "fix"; c.votes = {}; c.t0 = this.t; return { step: "find", ok: true, tiles: [], recs: [], done: false }; }
        return this.finish(s, ok, ok ? 1 : 0);
      }
      const ok = y.v === c.fk.fixOk; c.pick2 = y.v; c.votes2 = c.votes; return this.finish(s, ok, ok ? 3 : 1);
    }
    finish(s, ok, k) {
      const c = s.ch, live = s.t.members.filter(p => c.votes1[p] != null), recs = live.map(p => { const a = c.votes1[p] === c.at, b = !c.votes2 || c.votes2[p] == null || c.votes2[p] === c.fk.fixOk;
        return { pid: p, ok: a && b, chose: a && !b ? c.fk.fix[c.votes2[p]] : "" }; });
      this.res[c.tile] = 0; const tiles = k ? this.claim(s.id, c.tile, k) : [];
      c.step = "done"; c.out = { ok, tiles: tiles.length, found: c.pick === c.at }; s.rest = this.t + (ok ? 0 : REST); if (tiles.length) s.win++;
      if (!ok && !c.fk.made) s.again.push({ id: c.fk.id, at: s.n });
      if (c.fk.made && c.pick !== c.at) this.fooled[c.fk.made.by] = (this.fooled[c.fk.made.by] || 0) + 1;
      this.full = !this.own.some(o => !o);
      return { step: "end", ok, tiles, recs, done: true, ch: c };
    }
    claim(tid, tile, k) {   // 고른 칸 + 가까운 빈 칸 (우리 땅에 붙은 것부터)
      const got = [tile]; this.own[tile] = tid; const [x, z] = xz(this.cells[tile]);
      while (got.length < k) { const c = this.cells.map((q, i) => i).filter(i => !this.own[i] && !this.res[i] && this.near(i).some(j => this.own[j] === tid)).sort((a, b) => { const A = xz(this.cells[a]), B = xz(this.cells[b]); return Math.hypot(A[0] - x, A[1] - z) - Math.hypot(B[0] - x, B[1] - z); })[0];
        if (c == null) break; this.own[c] = tid; got.push(c); }
      return got;
    }
    // 학생에게 보내는 모습: 정해지기 전에는 어느 것이 가짜인지 절대 넣지 않아요
    view(tid) {
      const s = this.T.get(tid), c = s && s.ch; if (!c) return null;
      const o = { id: c.id, tile: c.tile, hard: c.hard, step: c.step, cards: c.cards, votes: c.votes, el: Math.round(this.t - c.t0), back: c.back };
      if (c.fk.made) o.made = 1;
      if (c.step !== "find") { o.at = c.at; o.pick = c.pick; if (c.fk.fix) o.fix = c.fk.fix; }
      if (c.step === "done") { o.out = c.out; o.tru = c.fk.tru; o.e = c.fk.e; o.ox = c.fk.ox; if (c.fk.made) o.nick = c.fk.made.nick; if (c.fk.fix) { o.fixOk = c.fk.fixOk; o.pick2 = c.pick2; } }
      return o;
    }
    map() { return { cells: this.cells, homes: this.homes, own: this.own, res: this.res }; }
  }
  window.LAND = { S, DIR, xz, key, indexOf, near, tileAt, island, sizeFor, openTiles, deck, playable, makeCh, nCards, tally, Land, shuffle, pick, WAIT_MAJ, WAIT_TOP, REST, NEEDS, NEG };
})();
