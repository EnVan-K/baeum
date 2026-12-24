/*
 * 🏝️ 탐정 섬의 3D 세계 — 선생님 TV와 학생 화면이 함께 씀 (규칙은 land-rules.js)
 *   const W = makeWorld($("view"), { coarse })  → 섬 만들기 · 땅 색칠 · 캐릭터 · 반짝이 · 카메라
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
const L = window.LAND, TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
export const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const lerpAng = (a, b, k) => a + angDiff(b, a) * k;
export { THREE };
export const EMOJI = { 수달: "🦦", 토끼: "🐰", 거북: "🐢", 펭귄: "🐧", 여우: "🦊", 판다: "🐼", 코알라: "🐨", 사자: "🦁", 호랑이: "🐯", 고양이: "🐱", 강아지: "🐶", 다람쥐: "🐿️", 부엉이: "🦉", 돌고래: "🐬", 고래: "🐳", 기린: "🦒", 코끼리: "🐘", 하마: "🦛", 공룡: "🦖", 문어: "🐙", 병아리: "🐥", 오리: "🦆", 앵무새: "🦜", 고슴도치: "🦔", 너구리: "🦝", 곰: "🐻", 원숭이: "🐵", 햄스터: "🐹", 나비: "🦋", 꿀벌: "🐝", 개구리: "🐸", 상어: "🦈", 유니콘: "🦄", 용: "🐉", 알파카: "🦙", 물개: "🦭", 얼룩말: "🦓", 사슴: "🦌" };
// ───────────────── 모양 도구 (방탈출·던전·마을과 같은 방식) ─────────────────
const MATS = new Map();
const mat = (c, r = 0.8, m = 0, o = null) => { const k = c + "|" + r + "|" + m + "|" + (o ? JSON.stringify(o) : ""); if (!MATS.has(k)) MATS.set(k, new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, o || {}))); return MATS.get(k); };
const glow = (c, i = 1.6) => mat(c, 0.4, 0, { emissive: c, emissiveIntensity: i });
const T3 = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => g.clone().scale(sx, sy, sz).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
const CYL = (rt, rb, h, s = 16) => new THREE.CylinderGeometry(rt, rb, h, s);
const SPH = (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
const CONE = (r, h, s = 12) => new THREE.ConeGeometry(r, h, s);
const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const plain = geo => { const g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); g.clearGroups(); return g; };
class Batch {
  constructor() { this.m = new Map(); }
  add(geo, m) { if (!this.m.has(m)) this.m.set(m, []); this.m.get(m).push(plain(geo)); return this; }
  build(parent, cast = true, receive = true) { for (const [m, gs] of this.m) { const mesh = new THREE.Mesh(mergeGeometries(gs, false), m); mesh.castShadow = cast; mesh.receiveShadow = receive; parent.add(mesh); gs.forEach(g => g.dispose()); } this.m.clear(); return parent; }
}
const VCOL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
class VBatch {
  constructor() { this.gs = []; }
  add(geo, c) { const g = plain(geo), col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute("color", new THREE.BufferAttribute(a, 3)); this.gs.push(g); return this; }
  mesh(m = VCOL) { const me = new THREE.Mesh(mergeGeometries(this.gs, false), m); me.castShadow = true; this.gs.forEach(g => g.dispose()); this.gs = []; return me; }
}
function canvasTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function pillSprite(txt, bg, hgt = 0.5) {
  const f = "900 34px 'Malgun Gothic', sans-serif", x0 = document.createElement("canvas").getContext("2d"); x0.font = f;
  const w = Math.min(680, Math.ceil(x0.measureText(txt).width) + 48), h = 64;
  const t = canvasTex(w, h, x => { x.fillStyle = bg; x.beginPath(); x.roundRect(4, 4, w - 8, h - 8, 28); x.fill(); x.strokeStyle = "rgba(255,255,255,.9)"; x.lineWidth = 5; x.stroke(); x.fillStyle = "#fff"; x.font = f; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(txt, w / 2, h / 2 + 2, w - 30); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, depthTest: false, transparent: true })); s.scale.set(hgt * w / h, hgt, 1); s.renderOrder = 5; return s;
}
const dropSprite = s => { if (!s) return; s.parent && s.parent.remove(s); s.material.map.dispose(); s.material.dispose(); };
const HALO = canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.35, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
const haloSprite = (c, s) => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: HALO, color: c, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending })); h.scale.set(s, s, 1); return h; };

// ───────────────── 동물 머리 (방탈출과 같음) ─────────────────
const ANIMAL = {
  수달: ["#9b6b43", "#ead2b4", "small"], 토끼: ["#f6f2ec", "#ffd9e0", "long"], 거북: ["#7cc36a", "#cdeaa8", "none"], 펭귄: ["#2f3542", "#ffffff", "none", "beak"],
  여우: ["#f08a3c", "#fff3e6", "tri"], 판다: ["#f8f8f6", "#f8f8f6", "round", "panda"], 코알라: ["#a9adb5", "#dcdee3", "big"], 사자: ["#e8b04a", "#f8e2ac", "round", "mane"],
  호랑이: ["#f39a2e", "#fff3e0", "round"], 고양이: ["#f2c48d", "#fff3e6", "tri"], 강아지: ["#d9a066", "#f5e1c8", "floppy"], 다람쥐: ["#b8743d", "#f0d2b0", "tri"],
  부엉이: ["#9a7652", "#ecd9bc", "tri", "beak"], 돌고래: ["#6fa8dc", "#e2f0fb", "none", "fin"], 고래: ["#4a78c2", "#d2e2f6", "none", "fin"], 기린: ["#f0c75e", "#fff0c8", "small", "antler"],
  코끼리: ["#a8aeb8", "#c4c9d1", "big", "trunk"], 하마: ["#a98bb5", "#dccbe3", "small"], 공룡: ["#6cc26c", "#d6f0c4", "none", "spikes"], 문어: ["#ff7b8a", "#ffc4cb", "none"],
  병아리: ["#ffd84d", "#fff2ad", "none", "beak"], 오리: ["#fff8e2", "#ffffff", "none", "beak"], 앵무새: ["#4cc16a", "#f7e35a", "none", "beak"], 고슴도치: ["#8a6a52", "#f0dcc4", "small", "spikes"],
  너구리: ["#8f8f96", "#ececee", "round"], 곰: ["#9a6a45", "#dbb690", "round"], 원숭이: ["#9a6a45", "#f2d3b0", "round"], 햄스터: ["#f2b872", "#fff1dc", "small"],
  나비: ["#c48cf0", "#f3e3ff", "none", "antenna"], 꿀벌: ["#ffd23f", "#fff3b0", "none", "antenna"], 개구리: ["#74c95c", "#d9f2c8", "none"], 상어: ["#7d8da3", "#eef2f6", "none", "fin"],
  유니콘: ["#fbf7ff", "#ffffff", "tri", "horn"], 용: ["#ef6a6a", "#ffd2ac", "small", "horn"], 알파카: ["#f3ead8", "#fffaf0", "tri"], 물개: ["#8a9099", "#cdd2d9", "none"],
  얼룩말: ["#f4f4f4", "#dedede", "tri"], 사슴: ["#c08a55", "#f2ddc2", "tri", "antler"] };
const darker = (c, k = 0.6) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString();
function headInto(b, ani) {
  const [f, m, ear, x] = ANIMAL[ani] || ["#d9b48f", "#f3e2c8", "round"], DARK = darker(f, 0.62), BL = "#1d1f26", WH = "#ffffff", PK = "#ffb3c1";
  const S = (g, c, ...t) => b.add(T3(g, ...t), c);
  S(SPH(0.64, 24, 18), f, 0, 0, 0);
  if (x === "beak") S(CONE(0.15, 0.36, 12), "#ffa53a", 0, -0.08, 0.68, Math.PI / 2);
  else { S(SPH(0.27, 14, 10), m, 0, -0.15, 0.48, 0, 0, 0, 1.15, 0.78, 0.75); S(SPH(0.075, 8, 6), BL, 0, -0.06, 0.69); }
  if (x === "panda") [-1, 1].forEach(s => S(SPH(0.16, 10, 8), BL, s * 0.22, 0.05, 0.5, 0, 0, 0, 1, 1.25, 0.6));
  [-1, 1].forEach(s => { S(SPH(0.085, 10, 8), x === "panda" ? WH : BL, s * 0.22, 0.06, 0.57); S(SPH(0.03, 6, 5), x === "panda" ? BL : WH, s * 0.2, 0.1, 0.645); S(SPH(0.1, 8, 6), PK, s * 0.38, -0.13, 0.46, 0, 0, 0, 1, 0.6, 0.35); });
  [-1, 1].forEach(s => {
    if (ear === "round") { S(SPH(0.21, 12, 8), x === "panda" ? BL : f, s * 0.43, 0.5, -0.02, 0, 0, 0, 1, 1, 0.6); S(SPH(0.12, 8, 6), m, s * 0.43, 0.5, 0.08, 0, 0, 0, 1, 1, 0.4); }
    else if (ear === "small") S(SPH(0.14, 10, 8), f, s * 0.42, 0.48, 0, 0, 0, 0, 1, 1, 0.6);
    else if (ear === "long") { S(new THREE.CapsuleGeometry(0.12, 0.55, 4, 10), f, s * 0.2, 0.98, -0.02, 0, 0, -s * 0.12); S(new THREE.CapsuleGeometry(0.06, 0.45, 4, 8), PK, s * 0.2, 0.98, 0.07, 0, 0, -s * 0.12); }
    else if (ear === "tri") { S(CONE(0.2, 0.42, 12), f, s * 0.36, 0.64, 0, 0, 0, -s * 0.38); S(CONE(0.1, 0.24, 10), PK, s * 0.35, 0.62, 0.08, 0, 0, -s * 0.38); }
    else if (ear === "big") S(SPH(0.42, 12, 8), x === "trunk" ? DARK : f, s * 0.62, 0.08, -0.05, 0, 0, 0, 0.28, 1, 0.9);
    else if (ear === "floppy") S(new THREE.CapsuleGeometry(0.13, 0.32, 4, 10), DARK, s * 0.58, 0.06, 0, 0, 0, s * 0.35);
  });
  if (x === "mane") S(new THREE.TorusGeometry(0.62, 0.2, 8, 24), DARK, 0, 0.02, -0.08);
  if (x === "horn") S(CONE(0.1, 0.55, 12), "#ffd36b", 0, 0.78, 0.22, 0.35);
  if (x === "antler") [-1, 1].forEach(s => { S(CYL(0.045, 0.05, 0.5, 6), DARK, s * 0.24, 0.78, 0, 0, 0, -s * 0.25); S(SPH(0.09, 8, 6), DARK, s * 0.3, 1.04, 0); });
  if (x === "trunk") S(new THREE.CapsuleGeometry(0.12, 0.5, 4, 10), f, 0, -0.38, 0.66, 0.55);
  if (x === "fin") S(CONE(0.25, 0.5, 10), DARK, 0, 0.66, -0.12, -0.45, 0, 0, 0.35, 1, 1);
  if (x === "spikes") for (let i = 0; i < 5; i++) S(CONE(0.12, 0.34, 8), DARK, (i - 2) * 0.2, 0.5 - Math.abs(i - 2) * 0.08, -0.45, -0.7);
  if (x === "antenna") [-1, 1].forEach(s => { S(CYL(0.025, 0.025, 0.5, 6), BL, s * 0.2, 0.82, 0, 0, 0, -s * 0.3); S(SPH(0.08, 8, 6), BL, s * 0.28, 1.05, 0); });
}

const hash = (q, r) => { let h = (q * 374761393 + r * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const GRASS = ["#e6ebbf", "#dfe6b4", "#ecefcb", "#e3e8c0"], TOP = 0.6;

export function makeWorld(host, o) {
  const COARSE = !!o.coarse;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, COARSE ? 1.5 : 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#8fd3f0"); scene.fog = new THREE.Fog("#8fd3f0", 60, 150);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  scene.add(new THREE.HemisphereLight("#ffffff", "#7fa37a", 1.35));
  const sun = new THREE.DirectionalLight("#fff1d6", 1.9); sun.castShadow = true; sun.shadow.mapSize.set(COARSE ? 1024 : 2048, COARSE ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; scene.add(sun, sun.target);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: renderer.capabilities.isWebGL2 ? 4 : 0 }));
  composer.addPass(new RenderPass(scene, camera)); const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.25, 0.4, 0.92); composer.addPass(bloom); composer.addPass(new OutputPass());
  function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h); bloom.resolution.set(w / 2, h / 2); camera.aspect = w / h; camera.fov = w < h ? 62 : 48; camera.updateProjectionMatrix(); }
  addEventListener("resize", resize); resize();
  const AQ = window.Game.AutoQuality({ renderer, composer, bloom, scene, resize });

  // 바다 · 구름 (언제나 있음)
  const sea = new THREE.Mesh(new THREE.CircleGeometry(200, 48).rotateX(-Math.PI / 2), mat("#3fa9d8", 0.35)); sea.position.y = -0.55; scene.add(sea);
  const clouds = new THREE.Group(); scene.add(clouds);
  for (let i = 0; i < 7; i++) { const vb = new VBatch(), n = 4; for (let k = 0; k < n; k++) vb.add(T3(SPH(rnd(1.2, 2.2), 10, 8), (k - 1.5) * 1.8, rnd(-0.2, 0.4), rnd(-0.6, 0.6), 0, 0, 0, 1, 0.7, 1), "#ffffff"); const m = vb.mesh(); m.castShadow = false; const a = i / 7 * TAU; m.position.set(Math.cos(a) * rnd(34, 48), rnd(9, 15), Math.sin(a) * rnd(34, 48)); m.userData.a = a; clouds.add(m); }

  // ── 섬 ──
  let isle = null;   // { g, cells, ix, R, tiles(Instanced), flags, col[], colT[], up[], own }
  const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), C3 = new THREE.Color();
  const YAX = new THREE.Vector3(0, 1, 0);
  function buildIsland(map, teams) {   // map = { cells, homes, own } · teams = [{ id, name, color }]
    if (isle) { scene.remove(isle.g); isle.g.traverse(x => { if (x.isInstancedMesh) x.dispose(); if (x.isMesh) x.geometry.dispose(); if (x.isSprite && x.material.map !== HALO) dropSprite(x); }); }
    const g = new THREE.Group(); scene.add(g); const cells = map.cells, N = cells.length, pos = cells.map(L.xz), R = Math.max(...pos.map(p => Math.hypot(p[0], p[1]))) + 2;
    const HEX = r => new THREE.CylinderGeometry(r, r, 1, 6);
    const tiles = new THREE.InstancedMesh(HEX(L.S * 0.965), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85 }), N); tiles.receiveShadow = true; tiles.castShadow = !COARSE; tiles.frustumCulled = false; g.add(tiles);
    const sand = new THREE.InstancedMesh(HEX(L.S * 1.32), mat("#f1dfa8", 0.95), N); sand.receiveShadow = true; sand.frustumCulled = false; g.add(sand);
    const foam = new THREE.InstancedMesh(HEX(L.S * 1.62), new THREE.MeshBasicMaterial({ color: "#c9ecf7" }), N); foam.frustumCulled = false; g.add(foam);
    pos.forEach(([x, z], i) => { M4.compose(P3.set(x, -0.42, z), Q4.identity(), S3.set(1, 0.55, 1)); sand.setMatrixAt(i, M4); M4.compose(P3.set(x, -1.03, z), Q4, S3.set(1, 1, 1)); foam.setMatrixAt(i, M4); });
    // 도전할 수 있는 칸 테두리
    const rim = new THREE.InstancedMesh(new THREE.RingGeometry(L.S * 0.72, L.S * 0.9, 6, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 6 + Math.PI / 6 * 0), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6, depthWrite: false }), N); rim.frustumCulled = false; rim.count = 0; g.add(rim);
    // 나무 · 바위 · 꽃 (칸마다 정해진 모양, 가운데는 비워서 걸어 다니기 좋게)
    const vb = new VBatch(), homes = new Set(Object.values(map.homes)); let nDeco = 0;
    cells.forEach(([q, r], i) => { if (homes.has(i)) return; const h = hash(q, r), [x, z] = pos[i], a = hash(r, q) * TAU, dx = Math.cos(a) * 0.95, dz = Math.sin(a) * 0.95;
      const tree = (tx, tz, s) => { vb.add(T3(CYL(0.09 * s, 0.13 * s, 0.6 * s, 6), tx, TOP + 0.3 * s, tz), "#8d6742"); if (h < 0.17) vb.add(T3(CONE(0.55 * s, 1.1 * s, 7), tx, TOP + 1.05 * s, tz), "#4f9e58").add(T3(CONE(0.42 * s, 0.85 * s, 7), tx, TOP + 1.55 * s, tz), "#5fb067"); else vb.add(T3(SPH(0.55 * s, 9, 7), tx, TOP + 1.0 * s, tz), "#66b45c").add(T3(SPH(0.36 * s, 8, 6), tx + 0.3 * s, TOP + 0.8 * s, tz + 0.1), "#78c46c"); nDeco++; };
      if (h < 0.3) { tree(x + dx, z + dz, 0.95); if (h < 0.1) tree(x - dz * 0.9, z + dx * 0.9, 0.75); }
      else if (h < 0.4) { vb.add(T3(new THREE.DodecahedronGeometry(0.38, 0), x + dx, TOP + 0.15, z + dz, h * 9, h * 5), "#a7adb5").add(T3(new THREE.DodecahedronGeometry(0.22, 0), x + dx * 0.7 + 0.35, TOP + 0.08, z + dz, h * 3), "#bcc2c9"); nDeco++; }
      else if (h < 0.62) for (let k = 0; k < 3; k++) { const b = a + k * 1.9, fx = x + Math.cos(b) * 0.95, fz = z + Math.sin(b) * 0.95; vb.add(T3(CYL(0.02, 0.02, 0.22, 4), fx, TOP + 0.11, fz), "#4f9e58").add(T3(SPH(0.09, 6, 5), fx, TOP + 0.25, fz), ["#ff8fab", "#ffd43b", "#ffffff", "#b197fc"][Math.floor(h * 97 + k) % 4]); nDeco++; } });
    if (nDeco) { const d = vb.mesh(); d.receiveShadow = true; g.add(d); }
    // 깃발 (차지한 칸)
    const pole = new THREE.InstancedMesh(T3(CYL(0.03, 0.03, 1, 5), 0, 0.5, 0), mat("#ffffff", 0.6), N), cg = new THREE.PlaneGeometry(0.55, 0.36); cg.translate(0.29, 0.82, 0);
    const cloth = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: "#ffffff", side: THREE.DoubleSide, roughness: 0.7 }), N); [pole, cloth].forEach(m => { m.frustumCulled = false; g.add(m); });
    isle = { g, cells, ix: L.indexOf(cells), pos, R, tiles, rim, pole, cloth, own: cells.map(() => 0), col: cells.map(([q, r]) => new THREE.Color(GRASS[Math.floor(hash(q + 7, r - 3) * GRASS.length)])), base: null, up: cells.map(() => 0), fl: cells.map(() => 0), delay: cells.map(() => 0), homes: {}, marks: new Map(), teams: new Map(), dirty: true };
    isle.base = isle.col.map(c => c.clone()); isle.goal = isle.col.map(c => c.clone());
    Object.assign(sun.shadow.camera, { left: -R - 3, right: R + 3, top: R + 3, bottom: -R - 3, near: 1, far: 90 }); sun.shadow.camera.updateProjectionMatrix(); sun.position.set(R * 0.5, 34, R * 0.6);
    teams.forEach(addTeam); setHomes(map.homes); setOwn(map.own, true); paintTiles();
    return isle;
  }
  const addTeam = t => isle && isle.teams.set(t.id, t);
  function setHomes(H) {   // 모둠 기지: 모둠 색 천막 + 이름표
    Object.entries(H).forEach(([tid, i]) => { if (isle.homes[tid]) return; const t = isle.teams.get(+tid); if (!t) return; const [x, z] = isle.pos[i], G = new THREE.Group(); G.position.set(x, TOP, z);
      G.add(new VBatch().add(T3(CYL(0.72, 0.78, 0.62, 10), 0, 0.31, -0.25), "#fff8e8").add(T3(CONE(1.0, 0.85, 10), 0, 1.03, -0.25), t.color).add(T3(BOX(0.4, 0.45, 0.1), 0, 0.23, 0.5), darker(t.color, 0.7)).add(T3(CYL(0.035, 0.035, 0.9, 5), 0, 1.8, -0.25), "#ffffff").add(T3(BOX(0.6, 0.36, 0.04), 0.31, 2.05, -0.25), t.color).mesh());
      isle.g.add(G); isle.homes[tid] = { i, x, z, G, sign: null, txt: "" }; });
  }
  function signs(big) {   // 이름표에 칸 수
    for (const [tid, h] of Object.entries(isle.homes)) { const t = isle.teams.get(+tid), n = isle.own.filter(o => o === +tid).length, txt = `${t.name} ${n}칸`; if (h.txt === txt) continue; h.txt = txt; dropSprite(h.sign); h.sign = pillSprite(txt, t.color, big ? 1.05 : 0.7); h.sign.position.set(0, 3.1, -0.25); h.G.add(h.sign); }
  }
  function setOwn(own, now) {   // 새 주인 → 칸이 통통 튀며 색이 바뀜. 돌려주는 값 = 새로 바뀐 칸
    const ch = []; own.forEach((t, i) => { if (isle.own[i] === t) return; isle.own[i] = t; ch.push(i); const T = isle.teams.get(t); isle.goal[i].copy(T ? C3.set(T.color).lerp(new THREE.Color("#ffffff"), 0.12) : isle.base[i]); });
    ch.forEach((i, k) => { if (now) { isle.col[i].copy(isle.goal[i]); isle.fl[i] = 1; } else { isle.delay[i] = Math.min(k, 6) * 0.18; isle.up[i] = 1; } }); isle.dirty = true; isle.anim = 2.5; return ch;
  }
  function paintTiles() {
    const hs = new Set(Object.values(isle.homes).map(h => h.i));
    isle.pos.forEach(([x, z], i) => { const u = isle.up[i], b = u > 0 && isle.delay[i] <= 0 ? Math.sin((1 - u) * Math.PI) * 0.55 : 0; M4.compose(P3.set(x, TOP - 0.5 + b, z), Q4.identity(), S3.set(1, 1, 1)); isle.tiles.setMatrixAt(i, M4); isle.tiles.setColorAt(i, isle.col[i]);
      const f = isle.own[i] && !hs.has(i) ? isle.fl[i] : 0; M4.compose(P3.set(x - 0.3, TOP + b, z - 0.55), Q4.setFromAxisAngle(YAX, Math.sin(T * 1.6 + i) * 0.25), S3.setScalar(Math.max(0.0001, f * 1.15))); isle.pole.setMatrixAt(i, M4); isle.cloth.setMatrixAt(i, M4);
      const t = isle.teams.get(isle.own[i]); isle.cloth.setColorAt(i, C3.set(t ? t.color : "#ffffff")); });
    [isle.tiles, isle.pole, isle.cloth].forEach(m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  }
  function setOpen(list, color) { list.forEach((i, k) => { M4.compose(P3.set(isle.pos[i][0], TOP + 0.03, isle.pos[i][1]), Q4.identity(), S3.set(1, 1, 1)); isle.rim.setMatrixAt(k, M4); }); isle.rim.count = list.length; isle.rim.instanceMatrix.needsUpdate = true; if (color) isle.rim.material.color.set(color); }
  function setRes(res) {   // 🔎 지금 도전 중인 칸
    for (const [i, s] of isle.marks) if (res[i] !== s.tid) { dropSprite(s.sp); isle.marks.delete(i); }
    res.forEach((tid, i) => { if (!tid || isle.marks.has(i)) return; const t = isle.teams.get(tid); if (!t) return; const sp = pillSprite("🔎", t.color, 0.95); sp.position.set(isle.pos[i][0], TOP + 1.6, isle.pos[i][1]); isle.g.add(sp); isle.marks.set(i, { tid, sp }); });
  }
  const tileAt = (x, z) => isle ? L.tileAt(isle.ix, x, z) : -1;

  // ── 캐릭터 (탐정 모자 + 모둠 색 옷) ──
  const avs = new Map();
  function setAv(pid, p, color, me, big) {   // p = { name, ani, on }
    const k = [p.ani, p.name, color, me ? 1 : 0].join("|"); let a = avs.get(pid); if (a && a.key === k) { a.on = p.on !== false; return a; }
    const old = a; if (a) dropAv(pid);
    const g = new THREE.Group(), b = new THREE.Group(), f = (ANIMAL[p.ani] || ["#d9b48f"])[0]; g.add(b);
    b.add(new VBatch().add(T3(new THREE.CapsuleGeometry(0.42, 0.42, 6, 14), 0, 1.02, 0), color).add(T3(CYL(0.46, 0.54, 0.5, 20), 0, 0.72, 0), color).add(T3(new THREE.TorusGeometry(0.36, 0.1, 6, 16), 0, 1.45, 0, Math.PI / 2), "#fff3bf").mesh());
    const legs = [1, -1].map(s => { const l = new THREE.Group(); l.position.set(s * 0.2, 0.55, 0); b.add(l); const m = new VBatch().add(T3(new THREE.CapsuleGeometry(0.16, 0.2, 4, 8), 0, -0.22, 0), "#2b3550").mesh(); m.castShadow = false; l.add(m); return l; });
    const arms = [1, -1].map(s => { const r = new THREE.Group(); r.position.set(s * 0.5, 1.36, 0); b.add(r); const m = new VBatch().add(T3(new THREE.CapsuleGeometry(0.13, 0.36, 4, 8), 0, -0.24, 0), color).add(T3(SPH(0.15, 10, 8), 0, -0.5, 0), f).mesh(); m.castShadow = false; r.add(m); r.rotation.z = s * 0.22; return r; });
    const head = new THREE.Group(); head.position.set(0, 2.02, 0); b.add(head); const hb = new VBatch(); headInto(hb, p.ani);
    hb.add(T3(SPH(0.27, 12, 8), 0, 0.68, -0.08, -0.15, 0, 0, 1, 0.8, 1), "#b08a5b").add(T3(CYL(0.4, 0.42, 0.04, 16), 0, 0.63, -0.04, -0.15), "#9a7547").add(T3(CYL(0.285, 0.29, 0.08, 16), 0, 0.68, -0.05, -0.15), darker(color, 0.8)); head.add(hb.mesh());
    const tag = pillSprite(`${EMOJI[p.ani] || "🙂"} ${p.name}`, me ? "#e8a317" : color, big ? 0.7 : 0.42); tag.position.y = big ? 3.4 : 3.15; g.add(tag); g.scale.setScalar(0.72); scene.add(g);
    a = { pid, key: k, g, b, legs, arms, tag, ph: Math.random() * 6, x: 0, z: 0, h: 0, sp: 0, tx: null, tz: null, nx: null, nz: null, nh: null, on: p.on !== false, hop: 0, placed: false }; if (old) ["x", "z", "h", "nx", "nz", "nh", "placed"].forEach(q => { a[q] = old[q]; });
    avs.set(pid, a); return a;
  }
  function dropAv(pid) { const a = avs.get(pid); if (!a) return; scene.remove(a.g); a.g.traverse(x => { if (x.isMesh) x.geometry.dispose(); }); dropSprite(a.tag); avs.delete(pid); }
  function homeSpot(tid, k) { const h = isle && isle.homes[tid]; if (!h) return [0, 0]; const a = Math.PI / 2 + (k - 1.5) * 0.95; return [h.x + Math.cos(a) * 1.2, h.z + Math.sin(a) * 1.2]; }
  function animAv(a, dt) {
    const m = clamp(a.sp / 5, 0, 1); a.ph += dt * (5 + 6 * m); const s = Math.sin(a.ph); a.legs[0].rotation.x = s * 0.65 * m; a.legs[1].rotation.x = -s * 0.65 * m; a.arms[0].rotation.x = -s * 0.55 * m - (a.hop > 0 ? 2.6 : 0); a.arms[1].rotation.x = s * 0.45 * m - (a.hop > 0 ? 2.6 : 0);
    if (a.hop > 0) a.hop -= dt; a.b.position.y = Math.abs(Math.cos(a.ph)) * 0.09 * m + (a.hop > 0 ? Math.abs(Math.sin(a.hop * 7)) * 0.6 : 0);
    const i = tileAt(a.x, a.z), u = i >= 0 ? isle.up[i] : 0; a.g.position.set(a.x, TOP + (u > 0 && isle.delay[i] <= 0 ? Math.sin((1 - u) * Math.PI) * 0.55 : 0), a.z); a.g.rotation.y = a.h; a.g.visible = a.on;
  }
  function follow(a, dt) {   // 받은 자리로 부드럽게
    if (a.nx == null) { a.sp = lerp(a.sp, 0, 1 - Math.exp(-dt * 10)); return; }
    const dx = a.nx - a.x, dz = a.nz - a.z, d = Math.hypot(dx, dz); if (d > 8 || !a.placed) { a.x = a.nx; a.z = a.nz; a.placed = true; } else { const k = 1 - Math.exp(-dt * 7); a.x += dx * k; a.z += dz * k; }
    a.sp = lerp(a.sp, Math.min(5, d * 6), 1 - Math.exp(-dt * 8)); if (a.nh != null) a.h = lerpAng(a.h, a.nh, 1 - Math.exp(-dt * 10));
  }
  // ── 반짝이 ──
  const N = 400, pg = new THREE.BufferGeometry(), pp = new Float32Array(N * 3), pc = new Float32Array(N * 3), pv = Array.from({ length: N }, () => ({ life: 0, vx: 0, vy: 0, vz: 0 })); let pi = 0; for (let i = 0; i < N; i++) pp[i * 3 + 1] = -99;
  pg.setAttribute("position", new THREE.BufferAttribute(pp, 3)); pg.setAttribute("color", new THREE.BufferAttribute(pc, 3)); const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.4, vertexColors: true, transparent: true, depthWrite: false, map: HALO })); pts.frustumCulled = false; scene.add(pts);
  function burst(x, y, z, color, n) { const c = new THREE.Color(color); for (let k = 0; k < n; k++) { const i = pi = (pi + 1) % N, v = pv[i], a = rnd(0, TAU), s = rnd(1, 3.5); pp[i * 3] = x; pp[i * 3 + 1] = y; pp[i * 3 + 2] = z; v.vx = Math.cos(a) * s; v.vz = Math.sin(a) * s; v.vy = rnd(3, 7); v.life = rnd(0.6, 1.3); pc[i * 3] = c.r; pc[i * 3 + 1] = c.g; pc[i * 3 + 2] = c.b; } }
  let T = 0, pLive = false;
  function tick(dt) {
    T += dt; clouds.children.forEach(c => { c.userData.a += dt * 0.008; const r = Math.hypot(c.position.x, c.position.z); c.position.x = Math.cos(c.userData.a) * r; c.position.z = Math.sin(c.userData.a) * r; });
    if (isle) {
      if (isle.anim > 0) { isle.anim -= dt; isle.up.forEach((u, i) => { if (u <= 0) return; if (isle.delay[i] > 0) { isle.delay[i] -= dt; if (isle.delay[i] <= 0) burst(isle.pos[i][0], TOP + 0.4, isle.pos[i][1], "#fff3bf", 14); return; } isle.up[i] = Math.max(0, u - dt * 1.7); isle.fl[i] = Math.min(1, isle.fl[i] + dt * 2.2); isle.col[i].lerp(isle.goal[i], 1 - Math.exp(-dt * 6)); });
        if (isle.anim <= 0) isle.goal.forEach((c, i) => { isle.col[i].copy(c); isle.up[i] = 0; isle.fl[i] = isle.own[i] ? 1 : 0; }); }
      if (isle.anim > 0 || (isle.wt = (isle.wt || 0) + dt) > 0.12) { isle.wt = 0; paintTiles(); }
      isle.rim.material.opacity = 0.45 + Math.sin(T * 3.5) * 0.25; for (const s of isle.marks.values()) s.sp.position.y = TOP + 1.7 + Math.sin(T * 3) * 0.18;
    }
    for (const a of avs.values()) animAv(a, dt);
    for (let i = 0; i < N; i++) { const v = pv[i]; if (v.life <= 0) continue; v.life -= dt; v.vy -= 9 * dt; pp[i * 3] += v.vx * dt; pp[i * 3 + 1] += v.vy * dt; pp[i * 3 + 2] += v.vz * dt; if (v.life <= 0) pp[i * 3 + 1] = -99; } pg.attributes.position.needsUpdate = true; pg.attributes.color.needsUpdate = true;
  }
  return { THREE, scene, camera, renderer, composer, AQ, sun, avs, buildIsland, addTeam, setHomes, setOwn, setOpen, setRes, signs, tileAt, setAv, dropAv, homeSpot, follow, burst, tick, render: () => composer.render(), get isle() { return isle; }, TOP };
}
