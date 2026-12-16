/* pid-to-3D-video engine
 * ---------------------------------------------------------------
 * Generic runtime for 3D process walkthroughs built with three.js.
 * A plant module (see references/plant-module.md) builds the scene
 * through the `api` object and returns its timeline: scenes, labels,
 * captions, an optional steps panel and an update(t) function.
 *
 * Every frame is a pure function of time t (seconds), so any frame
 * or scene can be rendered on its own, in any order.
 *
 * MIT licence. See LICENSE at the repository root.
 */
import * as THREE from 'three';

export const W = 1920, H = 1080, FPS = 30;

/* ---------- small maths helpers ---------- */
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const easeIO = t => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));
export const frac = x => x - Math.floor(x);
export const win = (t, a, b, f = 0.4) => sstep(a, a + f, t) * (1 - sstep(b - f, b, t));
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* Colour code used by labels, legend and flow indicators. Keep it consistent. */
export const C = { feed: '#5fa83c', slurry: '#8a5a2b', gas: '#e8b417', water: '#3f8fd2', heat: '#e8702a', elec: '#f2d23a', equip: '#5b6670', steam: '#b8c4cc', product: '#7b5cc4' };

export function run(plantFactory) {
  const RENDER = new URLSearchParams(location.search).has('render');
  if (RENDER) document.body.classList.add('render');

  /* ---------- renderer / scene ---------- */
  const glc = document.createElement('canvas'); glc.width = W; glc.height = H;
  const renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  {
    const c = document.createElement('canvas'); c.width = 4; c.height = 512; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#8aa6bb'); g.addColorStop(0.55, '#cdd9e1'); g.addColorStop(1, '#e3e8e6');
    x.fillStyle = g; x.fillRect(0, 0, 4, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
  }
  const camera = new THREE.PerspectiveCamera(38, W / H, 0.05, 900);
  scene.add(new THREE.HemisphereLight(0xf1f5ff, 0x6a5a48, 1.15));
  const sun = new THREE.DirectionalLight(0xfff6e8, 2.6); sun.castShadow = true; scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xe8f0ff, 0.65); scene.add(fill);

  /* Scale of the world: 'household' (metres, ~30 m site) or 'industrial' (~150 m site). */
  function configure({ scale = 'industrial', flowScale, fog, sunPos, sunTarget, shadow, near, far } = {}) {
    const ind = scale === 'industrial';
    api.flowScale = flowScale ?? (ind ? 1 : 0.28);
    scene.fog = new THREE.Fog(0xd7e0e3, ...(fog ?? (ind ? [170, 460] : [48, 120])));
    sun.position.set(...(sunPos ?? (ind ? [70, 110, 80] : [14, 22, 16])));
    sun.target.position.set(...(sunTarget ?? (ind ? [5, 0, -10] : [2, 0, -4])));
    const sh = shadow ?? (ind ? { size: 4096, half: [115, 80], near: 20, far: 320, normalBias: 0.1 } : { size: 2048, half: [24, 18], near: 2, far: 80, normalBias: 0.03 });
    sun.shadow.mapSize.set(sh.size, sh.size);
    Object.assign(sun.shadow.camera, { left: -sh.half[0], right: sh.half[0], top: sh.half[1], bottom: -sh.half[1], near: sh.near, far: sh.far });
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = sh.normalBias;
    fill.position.set(...(ind ? [-60, 30, 120] : [-10, 5, 22]));
    camera.near = near ?? (ind ? 0.3 : 0.05); camera.far = far ?? 900; camera.updateProjectionMatrix();
  }

  /* ---------- materials ---------- */
  const mat = (color, rough = 0.85, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
  function texFrom(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  const M = {
    concrete: mat(0xbdb8ae, 0.92), concreteIn: mat(0xa39d92, 0.95, 0, { side: THREE.DoubleSide }), concreteBack: mat(0xa39d92, 0.95, 0, { side: THREE.BackSide }),
    pipe: mat(0x9aa4ac, 0.38, 0.55), steel: mat(0xa9b1b8, 0.35, 0.6), dark: mat(0x2c3135, 0.6, 0.3), frame: mat(0x3d4a55, 0.6, 0.4),
    yellowSteel: mat(0xd8a93a, 0.5, 0.3), roof: mat(0x88939b, 0.5, 0.5), green: mat(0x3a9b48, 0.45, 0.2), white: mat(0xf1f2f0, 0.35, 0.05),
    brass: mat(0xb48d3e, 0.35, 0.7), red: mat(0xc2391f, 0.5), tank: mat(0x9fb0a6, 0.55, 0.35), vessel: mat(0x557587, 0.45, 0.4),
    plaster: mat(0xe1d7c6, 0.9), glass: mat(0x5d7f95, 0.1, 0.3), wood: mat(0x7b5a3c, 0.85), black: mat(0x1b1d1f, 0.5), tile: mat(0xcfc6b6, 0.7),
    brick: mat(0xa65a3d, 0.9), soilSide: mat(0x7a5a3d, 0.95), cropGreen: mat(0x4f8f37, 0.8, 0, { flatShading: true }),
    slurry: mat(0x6e4b2b, 0.45, 0, { side: THREE.DoubleSide }), sludge: mat(0x45301b, 0.55, 0, { side: THREE.DoubleSide }), digestate: mat(0x5e4329, 0.4),
    water: mat(0x4f93c8, 0.15, 0, { transparent: true, opacity: 0.85 }),
    ghost: mat(0x9fc0d6, 0.3, 0.1, { transparent: true, opacity: 0.4, depthWrite: false }),
    invisible: new THREE.MeshBasicMaterial({ visible: false }),
  };

  /* ---------- geometry helpers ---------- */
  const Y_AX = V(0, 1, 0);
  function box(x0, x1, y0, y1, z0, z1, m, { cast = true, recv = true, parent = scene } = {}) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m); o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    o.castShadow = cast; o.receiveShadow = recv; parent.add(o); return o;
  }
  function cylBetween(a, b, r, m, seg = 16) {
    const d = b.clone().sub(a); const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
    o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(Y_AX, d.normalize()); o.castShadow = true; o.receiveShadow = true; return o;
  }
  function pipeRun(pts, r, m = M.pipe, parent = scene) {
    const g = new THREE.Group();
    for (let i = 0; i < pts.length - 1; i++) g.add(cylBetween(pts[i], pts[i + 1], r, m));
    for (let i = 1; i < pts.length - 1; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(r * 1.15, 14, 10), m); s.position.copy(pts[i]); s.castShadow = true; g.add(s); }
    parent.add(g); return g;
  }
  function vcyl(x, z, r, y0, y1, m, seg = 32) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y1 - y0, seg), m); o.position.set(x, (y0 + y1) / 2, z); o.castShadow = true; o.receiveShadow = true; scene.add(o); return o; }
  function makePath(pts) {
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const total = cum[cum.length - 1];
    return { pts, total, at(s, out = new THREE.Vector3()) { s = clamp(s, 0, total); let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const f = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]); return out.lerpVectors(pts[i - 1], pts[i], f); } };
  }

  /* ---------- valves: lever turns from across the pipe (closed) to along it (open) ---------- */
  const valves = [];
  function valve(pos, axis, stem, { scale = 1, open = Infinity } = {}) {
    const g = new THREE.Group(); const a = axis.clone().normalize(), st = stem.clone().normalize(), c = a.clone().cross(st);
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, st, c)); g.position.copy(pos); g.scale.setScalar(scale);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), M.brass); body.scale.set(1.3, 1, 1); g.add(body);
    const sm = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 8), M.steel); sm.position.y = 0.09; g.add(sm);
    const piv = new THREE.Group(); piv.position.y = 0.14; g.add(piv); const lev = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.035), M.red); lev.position.x = 0.09; piv.add(lev);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(g); const v = { piv, open }; valves.push(v); return v;
  }

  /* ---------- flow sleeves: moving stripes on pipes show what flows, and which way ---------- */
  const FLOW = {
    gas: [[255, 200, 40], 1.6, 3.2], dirty: [[255, 200, 40], 1.6, 3.2], clean: [[255, 205, 45], 1.6, 3.2], water: [[70, 150, 230], 1.4, 2.4],
    hot: [[240, 115, 40], 1.4, 2.4], elec: [[255, 238, 120], 2.4, 14], dig: [[150, 95, 50], 1.4, 1.8], steam: [[220, 228, 235], 1.6, 3.6], product: [[150, 110, 230], 1.4, 2.4],
  };
  const flowMats = {}; const sleeves = [];
  function flowMat(kind) {
    if (flowMats[kind]) return flowMats[kind];
    const [rgb] = FLOW[kind]; const c = document.createElement('canvas'); c.width = 32; c.height = 256; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 30, 0, 200); g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.35, `rgba(${rgb},0.85)`); g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g; x.fillRect(0, 30, 32, 170);
    if (kind === 'dirty') { x.fillStyle = 'rgba(70,60,80,0.95)'; for (const [px, py] of [[8, 70], [22, 120], [12, 160], [26, 60]]) { x.beginPath(); x.arc(px, py, 5, 0, 7); x.fill(); } }
    const t = texFrom(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return (flowMats[kind] = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
  }
  function sleeve(pts, r, kind, on, off = Infinity) {
    const base = flowMat(kind), m = base.clone(); m.map = base.map; const period = FLOW[kind][1] * api.flowScale; let cum = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = a.distanceTo(b); const geo = new THREE.CylinderGeometry(r, r, L, 14, 1, true); const uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setY(k, (cum + uv.getY(k) * L) / period);
      const o = new THREE.Mesh(geo, m); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(Y_AX, b.clone().sub(a).normalize()); scene.add(o); cum += L;
    }
    sleeves.push({ m, on, off });
  }

  /* ---------- instanced particles ---------- */
  function particles(n, geo, material) { const im = new THREE.InstancedMesh(geo, material, n); im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); return im; }
  const dmy = new THREE.Object3D(), col = new THREE.Color();
  function setP(im, i, x, y, z, s, sy = s, rz = 0, rx = 0) { dmy.position.set(x, y, z); dmy.scale.set(s, sy, s); dmy.rotation.set(rx, 0, rz); dmy.updateMatrix(); im.setMatrixAt(i, dmy.matrix); }
  function initCols(im, f) { for (let i = 0; i < im.count; i++) im.setColorAt(i, col.set(f(i))); im.instanceColor.needsUpdate = true; }

  const api = {
    THREE, scene, camera, renderer, configure, flowScale: 1, M, C, V, mat, texFrom,
    clamp, lerp, sstep, easeIO, frac, rng, win,
    box, cylBetween, pipeRun, vcyl, makePath, valve, sleeve, particles, setP, initCols,
  };
  configure();
  const plant = plantFactory(api);
  const DUR = plant.duration ?? plant.scenes[plant.scenes.length - 1].t1;

  /* ---------- camera ---------- */
  const SC = plant.scenes;
  const sceneAt = t => { const i = SC.findIndex(s => t >= s.t0 && t < s.t1); return i < 0 ? SC.length - 1 : i; };
  const curves = SC.map(s => ({ p: new THREE.CatmullRomCurve3(s.keys.map(k => V(...k[0])), false, 'centripetal'), q: new THREE.CatmullRomCurve3(s.keys.map(k => V(...k[1])), false, 'centripetal') }));
  const tgt = new THREE.Vector3();
  function updateCamera(t) {
    const i = sceneAt(t), s = SC[i], u = (t - s.t0) / (s.t1 - s.t0); const e = s.ease ? s.ease(u) : easeIO(u);
    curves[i].p.getPoint(clamp(e, 0, 1), camera.position); curves[i].q.getPoint(clamp(e, 0, 1), tgt); camera.lookAt(tgt);
  }

  /* ---------- per-frame world update ---------- */
  function updateWorld(t) {
    for (const v of valves) v.piv.rotation.y = (1 - sstep(v.open - 0.5, v.open + 0.3, t)) * Math.PI / 2;
    for (const s of sleeves) { s.m.opacity = 0.95 * sstep(s.on, s.on + 0.6, t) * (1 - sstep(s.off, s.off + 0.5, t)); s.m.visible = s.m.opacity > 0.005; }
    for (const k in flowMats) flowMats[k].map.offset.y = -t * FLOW[k][2] / FLOW[k][1];
    plant.update(t);
  }

  /* ---------- overlay: labels, captions, chip, title, legend, steps ---------- */
  const out = document.getElementById('out'); const ctx = out.getContext('2d');
  const FONT = 'Inter, "Segoe UI", system-ui, sans-serif';
  function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  const proj = new THREE.Vector3();
  function toScreen(p) { proj.set(p[0], p[1], p[2]).project(camera); return [(proj.x * 0.5 + 0.5) * W, (-proj.y * 0.5 + 0.5) * H, proj.z]; }
  function wrap(c, text, maxW) { const words = text.split(' '); const lines = []; let line = ''; for (const w of words) { const tl = line ? line + ' ' + w : w; if (c.measureText(tl).width > maxW && line) { lines.push(line); line = w; } else line = tl; } if (line) lines.push(line); return lines; }
  // tag: 0 none, 1 'illustrative' (not in the source PFD), 2 'optional' (dashed box)
  function drawLabel(text, p, dx, dy, color, a, tag = 0) {
    const [sx, sy, sz] = toScreen(p); if (sz > 1) return;
    const c = ctx; c.save(); c.globalAlpha = a; c.font = `600 25px ${FONT}`;
    const tagText = tag === 1 ? 'illustrative' : tag === 2 ? 'optional' : '';
    const tw = c.measureText(text).width; c.font = `600 17px ${FONT}`; const gw = tagText ? c.measureText(tagText).width + 18 : 0;
    const w = tw + 34 + (tagText ? gw + 10 : 0), h = 44;
    const bx = dx >= 0 ? sx + dx : sx + dx - w, by = sy + dy - h / 2, ex = dx >= 0 ? bx : bx + w, ey = sy + dy;
    c.lineCap = 'round'; c.strokeStyle = 'rgba(10,14,18,0.45)'; c.lineWidth = 5; c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
    c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
    c.fillStyle = color; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(sx, sy, 6.5, 0, 7); c.fill(); c.stroke();
    c.shadowColor = 'rgba(0,0,0,0.28)'; c.shadowBlur = 12; c.shadowOffsetY = 3; c.fillStyle = 'rgba(255,255,255,0.95)';
    if (tag === 2) c.setLineDash([7, 5]);
    rrect(c, bx, by, w, h, 8); c.fill(); c.shadowColor = 'transparent';
    if (tag === 2) { c.strokeStyle = '#7a8a96'; c.lineWidth = 2; c.stroke(); c.setLineDash([]); }
    c.fillStyle = color; rrect(c, bx, by, 7, h, 3); c.fill();
    c.fillStyle = '#1b242b'; c.textBaseline = 'middle'; c.font = `600 25px ${FONT}`; c.fillText(text, bx + 20, by + h / 2 + 1);
    if (tagText) { const gx = bx + 20 + tw + 10; c.fillStyle = '#e6eaee'; rrect(c, gx, by + 10, gw, 24, 12); c.fill(); c.fillStyle = '#5b6670'; c.font = `600 17px ${FONT}`; c.fillText(tagText, gx + 9, by + 23); }
    c.restore();
  }
  function drawCaption(t) {
    const cap = plant.captions.find(c => t >= c[0] && t < c[1]); if (!cap) return; const a = win(t, cap[0], cap[1], 0.25);
    const c = ctx; c.save(); c.globalAlpha = a; c.font = `500 36px ${FONT}`; const lines = wrap(c, cap[2], 1400); const lh = 48;
    const w = Math.max(...lines.map(l => c.measureText(l).width)) + 64, h = lines.length * lh + 30, x = (W - w) / 2, y = H - 64 - h;
    c.fillStyle = 'rgba(12,17,21,0.72)'; rrect(c, x, y, w, h, 12); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => c.fillText(l, W / 2, y + 15 + lh / 2 + i * lh + 1)); c.restore();
  }
  function drawChip(t) {
    const i = sceneAt(t); if (i === 0) return; const s = SC[i]; const a = win(t, s.t0 + 0.2, s.t1 - 0.1, 0.4);
    const c = ctx; c.save(); c.globalAlpha = a; c.font = `600 26px ${FONT}`; const w = c.measureText(s.name).width + 100;
    c.fillStyle = 'rgba(12,17,21,0.72)'; rrect(c, 56, 50, w, 56, 10); c.fill();
    c.fillStyle = '#e0b12a'; c.font = `700 24px ${FONT}`; c.textBaseline = 'middle'; c.fillText(String(i).padStart(2, '0'), 76, 79);
    c.fillStyle = '#fff'; c.font = `600 26px ${FONT}`; c.fillText(s.name, 124, 79); c.restore();
  }
  function drawTitle(t) {
    const s0 = SC[0]; const a = win(t, s0.t0 + 0.25, s0.t1 - 0.3, 0.6); if (a <= 0) return; const c = ctx; c.save(); c.globalAlpha = a;
    const g = c.createLinearGradient(0, 0, 1150, 0); g.addColorStop(0, 'rgba(10,15,19,0.78)'); g.addColorStop(1, 'rgba(10,15,19,0)'); c.fillStyle = g; c.fillRect(0, 40, 1250, 220);
    c.fillStyle = '#e0b12a'; c.fillRect(64, 78, 8, 150); c.fillStyle = '#fff'; c.font = `800 70px ${FONT}`; c.textBaseline = 'alphabetic'; c.fillText(plant.title, 96, 150);
    c.font = `500 32px ${FONT}`; c.fillStyle = '#dfe7ec'; c.fillText(plant.subtitle ?? '', 98, 205); c.restore();
  }
  function drawLegend(a, pos, y0) {
    if (a <= 0 || !plant.legend) return; const c = ctx; c.save(); c.globalAlpha = a;
    const items = plant.legend.items, note = plant.legend.note;
    const x = pos === 'left' ? 56 : W - 330, y = y0 ?? (pos === 'left' ? 128 : 56), w = 274, h = 46 + items.length * 38 + (note ? 44 : 0);
    c.fillStyle = 'rgba(12,17,21,0.72)'; rrect(c, x, y, w, h, 12); c.fill();
    c.font = `600 21px ${FONT}`; c.fillStyle = '#9fb0ba'; c.textBaseline = 'middle'; c.fillText('COLOUR KEY', x + 22, y + 28);
    items.forEach(([n, cl], i) => { const yy = y + 66 + i * 38; c.fillStyle = cl; rrect(c, x + 22, yy - 9, 34, 18, 5); c.fill(); c.fillStyle = '#fff'; c.font = `500 23px ${FONT}`; c.fillText(n, x + 72, yy + 1); });
    if (note) { const yy = y + 66 + items.length * 38 + 6; c.fillStyle = '#e6eaee'; rrect(c, x + 22, yy - 12, 104, 24, 12); c.fill(); c.fillStyle = '#5b6670'; c.font = `600 17px ${FONT}`; c.fillText('illustrative', x + 31, yy + 1); c.fillStyle = '#c9d4da'; c.font = `500 18px ${FONT}`; c.fillText('= not in the PFD', x + 134, yy + 1); }
    c.restore();
  }
  function drawSteps(t) {
    const P = plant.steps; if (!P) return; const a = win(t, P.t0, P.t1, 0.6); if (a <= 0) return; const c = ctx; c.save(); c.globalAlpha = a;
    const n = P.items.length, x = W - 640, y = 130, w = 584, rowH = n > 4 ? 96 : 118, h = 84 + rowH * n;
    c.fillStyle = 'rgba(12,17,21,0.78)'; rrect(c, x, y, w, h, 14); c.fill();
    c.fillStyle = '#9fb0ba'; c.font = `600 21px ${FONT}`; c.textBaseline = 'middle'; c.fillText(P.heading.toUpperCase(), x + 26, y + 40);
    const first = Math.min(...P.items.map(s => s[2]));
    P.items.forEach(([name, desc, s0, s1], i) => {
      const yy = y + 76 + i * rowH; const act = sstep(s0 - 0.3, s0 + 0.2, t) * (1 - sstep(s1 - 0.2, s1 + 0.3, t)); const done = t > s1;
      if (act > 0.01) { c.fillStyle = `rgba(224,177,42,${0.16 * act})`; rrect(c, x + 14, yy, w - 28, rowH - 12, 10); c.fill(); }
      c.globalAlpha = a * (0.55 + 0.45 * Math.max(act, done ? 0.6 : 0, t < first ? 0.8 : 0));
      c.fillStyle = act > 0.5 ? '#e0b12a' : '#5d6b74'; c.beginPath(); c.arc(x + 52, yy + 36, 22, 0, 7); c.fill();
      c.fillStyle = act > 0.5 ? '#151a1d' : '#fff'; c.font = `700 22px ${FONT}`; c.textAlign = 'center'; c.fillText(String(i + 1), x + 52, yy + 37); c.textAlign = 'left';
      c.fillStyle = '#fff'; c.font = `700 27px ${FONT}`; c.fillText(name, x + 92, yy + 30);
      c.fillStyle = '#c9d4da'; c.font = `500 20px ${FONT}`; wrap(c, desc, w - 120).forEach((l, j) => c.fillText(l, x + 92, yy + 64 + j * 25));
      if (P.molecules !== false) { const k = [1, 3, 5, 7, 9][Math.min(i, 4)], r = [16, 10, 7, 5, 4][Math.min(i, 4)]; for (let q = 0; q < k; q++) { c.fillStyle = ['#8a6a44', '#a0824c', '#b8a060', '#e8b417', '#e8b417'][Math.min(i, 4)]; c.beginPath(); c.arc(x + w - 46 - (q % 4) * (r * 2.2), yy + 26 + Math.floor(q / 4) * (r * 2.4), r, 0, 7); c.fill(); } }
      c.globalAlpha = a;
    });
    c.restore();
  }
  function drawOverlay(t) {
    ctx.drawImage(glc, 0, 0);
    for (const l of plant.labels) { const a = win(t, l[0], l[1], 0.35); if (a > 0.01) drawLabel(l[2], l[3], l[4], l[5], l[6], a, l[7] ?? 0); }
    drawSteps(t); drawTitle(t);
    for (const [a0, a1, pos, y0] of (plant.legend?.windows ?? [])) drawLegend(win(t, a0, a1, 0.5), pos, y0);
    drawChip(t); drawCaption(t);
    const i = sceneAt(t), s = SC[i]; const d = Math.max(1 - sstep(s.t0, s.t0 + 0.35, t), sstep(s.t1 - 0.35, s.t1, t));
    if (d > 0.001) { ctx.fillStyle = `rgba(8,10,12,${d})`; ctx.fillRect(0, 0, W, H); }
  }

  function frame(t) { t = clamp(t, 0, DUR - 1e-4); updateWorld(t); updateCamera(t); renderer.render(scene, camera); drawOverlay(t); }
  window.renderFrame = t => { frame(t); return out.toDataURL('image/jpeg', 0.92); };
  window.renderThumb = () => {
    const T = plant.thumb ?? {}; const t = T.t ?? SC[Math.min(3, SC.length - 1)].t0 + 4;
    updateWorld(t); if (T.camera) { camera.position.set(...T.camera[0]); camera.lookAt(V(...T.camera[1])); } else updateCamera(t);
    renderer.render(scene, camera); ctx.drawImage(glc, 0, 0);
    ctx.save(); const g = ctx.createLinearGradient(0, 0, 1300, 0); g.addColorStop(0, 'rgba(10,15,19,0.85)'); g.addColorStop(1, 'rgba(10,15,19,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1400, H); ctx.fillStyle = '#e0b12a'; ctx.fillRect(90, 330, 10, 330);
    ctx.fillStyle = '#fff'; ctx.font = `800 104px ${FONT}`; (T.lines ?? [plant.title]).slice(0, 2).forEach((l, i) => ctx.fillText(l, 130, 430 + i * 115));
    ctx.font = `500 40px ${FONT}`; ctx.fillStyle = '#dfe7ec'; ctx.fillText(T.sub ?? plant.subtitle ?? '', 134, 625);
    ctx.font = `600 30px ${FONT}`; ctx.fillStyle = '#e0b12a'; ctx.fillText(T.kicker ?? '3D PROCESS WALKTHROUGH', 134, 300); ctx.restore();
    return out.toDataURL('image/png');
  };
  // What make_video.py reads: duration, scene windows, captions, audio cues.
  window.PLAN = { duration: DUR, fps: FPS, title: plant.title, scenes: SC.map(s => [s.t0, s.t1, s.name]), captions: plant.captions, audio: plant.audio ?? {} };

  /* ---------- interactive player (when not rendering) ---------- */
  const start = async () => {
    await document.fonts.load(`600 25px Inter`).catch(() => {});
    window.ready = true;
    if (RENDER) return;
    const playB = document.getElementById('play'), scrub = document.getElementById('scrub'), timeL = document.getElementById('time'), sc = document.getElementById('scenes');
    scrub.max = DUR;
    let playing = true, t = 0, last = performance.now();
    SC.forEach((s, i) => { const b = document.createElement('button'); b.textContent = i === 0 ? 'Start' : String(i); b.title = s.name; b.onclick = () => { t = s.t0 + 0.4; }; sc.appendChild(b); });
    playB.onclick = () => { playing = !playing; playB.textContent = playing ? 'Pause' : 'Play'; };
    scrub.oninput = () => { t = parseFloat(scrub.value); };
    const loop = now => { const dt = Math.min(0.1, (now - last) / 1000); last = now; if (playing) { t += dt; if (t >= DUR) t = 0; } frame(t); scrub.value = t.toFixed(2); timeL.textContent = `${t.toFixed(1)} / ${DUR.toFixed(1)} s`; [...sc.children].forEach((b, i) => b.classList.toggle('on', i === sceneAt(t))); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  };
  start();
}
