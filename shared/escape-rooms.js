/*
 * 🔐 모둠 방탈출 — 방 5개 + 마지막 문의 규칙 (선생님 TV와 학생 화면·미리 보기가 같이 씀)
 *   방마다 실험대 네 자리(▲●■★). 자리 주인이 그 자리 문제를 NEED개 맞히면 '숨은 단서'가 주인 화면에만 보여요.
 *   칠판 순서대로 네 단서를 자물쇠에 넣으면 문이 열려요. 마지막 문은 모둠 모두가 가운데 동그라미에 서면 열려요.
 *   ESCAPE.newTeam / startRoom / owners / fixOwners / view / solve / tryCode / inFinal
 */
(function () {
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const NEED = 2;
  const SHAPES = [{ k: "▲", col: "#ff6b6b" }, { k: "●", col: "#4dabf7" }, { k: "■", col: "#51cf66" }, { k: "★", col: "#fcc419" }];
  const WORDS_KO = ["해바라기", "대한민국", "호랑나비", "고슴도치", "코스모스", "도토리묵", "무지개떡", "개나리꽃"];
  const WORDS_EN = ["STAR", "FISH", "CAKE", "LION", "TREE", "BIRD", "MILK", "FROG", "DUCK", "BOOK", "MOON", "SHIP"];
  const COLORS = { 빨강: "#fa5252", 노랑: "#fcc419", 파랑: "#339af0", 초록: "#40c057", 보라: "#9775fa" };
  const DIRS = ["↑", "→", "↓", "←"];
  const LOCKS = {   // 자물쇠 종류: 단서 이름 · 버튼
    num: { hint: "숫자", pool: "0123456789".split(""), pad: "1234567890".split("") },
    word: { hint: "글자", word: WORDS_KO },
    dir: { hint: "방향", pool: DIRS, pad: DIRS },
    color: { hint: "색깔", pool: Object.keys(COLORS), pad: Object.keys(COLORS) },
    abc: { hint: "알파벳", word: WORDS_EN },
  };
  const ROOMS = [
    { key: "sci", name: "과학실", em: "🧪", subj: "과학", lock: "num", wall: "#cfe6dd", base: "#5f7d72", floor: ["#f8f9fa", "#e9ecef"], items: ["현미경", "비커", "지구본", "화분"] },
    { key: "lib", name: "도서관", em: "📚", subj: "국어", lock: "word", wall: "#f1e2c6", base: "#8a6a45", floor: ["#e9d8bd", "#dcc7a5"], items: ["책 더미", "붓과 먹", "두루마리", "한글 블록"] },
    { key: "soc", name: "사회과실", em: "🗺️", subj: "사회", lock: "dir", wall: "#e6dcc8", base: "#7d6a52", floor: ["#efe7da", "#e2d6c3"], items: ["옛날 지도", "나침반", "항아리", "깃발"] },
    { key: "math", name: "수학실", em: "🔢", subj: "수학", lock: "color", wall: "#d6e2ff", base: "#4c5f9a", floor: ["#f1f5ff", "#e0e8fb"], items: ["주판", "쌓기나무", "삼각자", "시계"] },
    { key: "eng", name: "영어실", em: "🔤", subj: "영어", lock: "abc", wall: "#ffe0ec", base: "#a14d6e", floor: ["#fff5f9", "#fbe6ef"], items: ["ABC 블록", "사과 바구니", "우산", "우체통"] },
    { key: "end", name: "마지막 문", em: "🚪", final: true, wall: "#e6dcf5", base: "#5f4b8b", floor: ["#f3eefc", "#e5dcf7"], items: [] },
  ];
  const FINAL = { x: 0, z: 0.5, r: 2.4 };   // 마지막 방 가운데 동그라미

  function makeLock(r) {
    const L = LOCKS[ROOMS[r].lock], order = shuffle([0, 1, 2, 3]), toks = [];
    let pad;
    if (L.word) { const w = [...pick(L.word)]; order.forEach((si, j) => { toks[si] = w[j]; });
      const pool = L.word === WORDS_KO ? [...new Set(WORDS_KO.join(""))] : "ABCDEFGHIKLMNOPRSTUW".split(""), base = [...new Set(w)];
      pad = shuffle([...base, ...shuffle(pool.filter(x => !base.includes(x))).slice(0, 8 - base.length)]); }
    else { for (let i = 0; i < 4; i++) toks[i] = pick(L.pool); pad = L.pad.slice(); }
    return { order, toks, pad, ans: order.map(si => toks[si]).join(",") };
  }
  function newTeam(id, name, color) { return { id, name, color, members: [], room: 0, lock: null, st: [], own: [], keys: 0, tries: 0, openAt: 0, done: 0 }; }
  function startRoom(T, r, live) {
    T.room = r; T.openAt = 0;
    if (ROOMS[r].final) { T.lock = null; T.st = []; T.own = []; return; }
    T.lock = makeLock(r); T.st = [0, 1, 2, 3].map(() => ({ got: 0, done: false }));
    const L = T.members.filter(live), M = L.length ? L : T.members, off = Math.floor(Math.random() * 4);
    T.own = [0, 1, 2, 3].map(i => M.length ? M[(i + off) % M.length] : null);   // 방마다 자리 주인이 조금씩 바뀌게
  }
  // 자리 주인이 나갔으면 남은 친구 중 자리가 가장 적은 친구에게 (찾은 단서도 그 친구 화면으로)
  function fixOwners(T, live) {
    const L = T.members.filter(live); if (!L.length || !T.own.length) return false; let ch = false;
    const cnt = q => T.own.filter(x => x === q).length;
    T.own.forEach((p, i) => { if (p && L.includes(p)) return; const to = L.slice().sort((a, b) => cnt(a) - cnt(b))[0]; T.own[i] = to; ch = true; });
    // 돌아온 친구·늦게 온 친구에게 자리가 없으면: 자리를 2개 이상 가진 친구의 '아직 못 푼' 자리를 하나 넘겨줌 (찾은 단서는 옮기지 않아요)
    for (let guard = 0; guard < 4; guard++) {
      const idle = L.find(q => cnt(q) === 0); if (!idle) break;
      const i = T.own.findIndex((p, k) => cnt(p) >= 2 && !(T.st[k] && T.st[k].done)); if (i < 0) break;
      T.own[i] = idle; if (T.st[i]) T.st[i].got = 0; ch = true;
    }
    return ch;
  }
  function view(T, pid) {
    const R = ROOMS[T.room];
    return { t: "team", tid: T.id, name: T.name, color: T.color, room: T.room, keys: T.keys, opening: !!T.openAt, done: T.done || 0, members: T.members.slice(),
      lock: T.lock ? { type: R.lock, order: T.lock.order, pad: T.lock.pad } : null,
      st: T.st.map((s, i) => ({ o: T.own[i], got: s.got, done: s.done, tok: s.done && T.own[i] === pid ? T.lock.toks[i] : null })) };
  }
  function solve(T, pid, r, i) {
    if (r !== T.room || !T.st[i] || T.st[i].done || T.own[i] !== pid || T.openAt) return null;
    T.st[i].got++; if (T.st[i].got >= NEED) { T.st[i].done = true; return "done"; } return "got";
  }
  function tryCode(T, r, v) { if (r !== T.room || !T.lock || T.openAt) return null; T.tries++; return String(v) === T.lock.ans; }
  const inFinal = (x, z) => Math.hypot(x - FINAL.x, z - FINAL.z) <= FINAL.r;
  window.ESCAPE = { NEED, SHAPES, ROOMS, LOCKS, COLORS, FINAL, shuffle, newTeam, startRoom, fixOwners, view, solve, tryCode, inFinal };
})();
