/* Household fixed-dome biogas system: worked example for pid-to-3D-video.
 * Built exactly to the source PFD (W.C, hogpen, crop residues, inlet, fixed-dome digester with
 * gas holder, cover and water pool, outlet, storage pool, gas pipe, valves, gas meter,
 * desulfurizer, pressure gauge, water heater, stove, generator, lamps, farm crop).
 * The underground parts are drawn as a cutaway diorama.
 */
export default function (api) {
const { THREE, scene, M, C, V, mat, texFrom, clamp, lerp, sstep, easeIO, frac, rng, win,
  box, cylBetween, pipeRun, makePath, valve, sleeve, particles, setP, initCols } = api;
api.configure({ scale: 'household' });

/* ---------- materials for this plant ---------- */
Object.assign(M, {
  concrete: mat(0xbdb8ae, 0.92), concreteIn: mat(0xa39d92, 0.95, 0, { side: THREE.DoubleSide }),
  concreteBack: mat(0xa39d92, 0.95, 0, { side: THREE.BackSide }),
  pipe: mat(0x9aa4ac, 0.38, 0.55), steel: mat(0xa9b1b8, 0.35, 0.6), dark: mat(0x2c3135, 0.6, 0.3),
  brick: mat(0xa65a3d, 0.9), plaster: mat(0xe6dccb, 0.9), roof: mat(0x88939b, 0.5, 0.5),
  wood: mat(0x7b5a3c, 0.85), tile: mat(0xcfc6b6, 0.7), white: mat(0xf1f2f0, 0.35, 0.05),
  brass: mat(0xb48d3e, 0.35, 0.7), red: mat(0xc2391f, 0.5), green: mat(0x3a9b48, 0.45, 0.2),
  soilSide: mat(0x7a5a3d, 0.95),
  slurry: mat(0x6e4b2b, 0.45, 0, { side: THREE.DoubleSide }), sludge: mat(0x45301b, 0.55, 0, { side: THREE.DoubleSide }),
  digestate: mat(0x5e4329, 0.4),
  water: mat(0x4f93c8, 0.15, 0, { transparent: true, opacity: 0.85 }),
  gasFace: new THREE.MeshBasicMaterial({ color: 0xf4c430, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }),
  gasVol: new THREE.MeshBasicMaterial({ color: 0xf4c430, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }),
  straw: mat(0xc7a75a, 0.95), cropGreen: mat(0x4f8f37, 0.8, 0, { flatShading: true }),
  glass: mat(0x5d7f95, 0.1, 0.3), black: mat(0x1b1d1f, 0.5),
  invisible: new THREE.MeshBasicMaterial({ visible: false })
});

/* ---------- digester geometry (fixed dome, PFD) ---------- */
const RI = 1.8, RO = 2.0, YF_I = -4.4, YF_O = -4.6, YC = -3.15, RSI = 1.95, RSO = 2.15, NI = 0.4, NO = 0.6;
const YD_I = YC + Math.sqrt(RSI * RSI - RI * RI), YN_I = YC + Math.sqrt(RSI * RSI - NI * NI);
const YD_O = YC + Math.sqrt(RSO * RSO - RO * RO), YN_O = YC + Math.sqrt(RSO * RSO - NO * NO);
const rIn = y => y <= YD_I ? RI : y <= YN_I ? Math.sqrt(Math.max(0, RSI * RSI - (y - YC) ** 2)) : NI;
const rOut = y => y <= YD_O ? RO : y <= YN_O ? Math.sqrt(Math.max(0, RSO * RSO - (y - YC) ** 2)) : NO;
function sampleYs(a, b, n = 90, brk = [YD_I, YN_I, YD_O, YN_O]) {
  const ys = []; for (let i = 0; i <= n; i++) ys.push(a + (b - a) * i / n);
  brk.forEach(v => { if (v > a && v < b) ys.push(v - 1e-4, v + 1e-4); });
  return ys.sort((p, q) => p - q);
}
const COVER_Y0 = -0.6, COVER_Y1 = -0.45, WATER_Y1 = -0.1;

/* ---------- canvas textures ---------- */
const STRATA = x => [-0.35 + 0.05 * Math.sin(x * 1.7) + 0.03 * Math.sin(x * 4.1), -1.75 + 0.12 * Math.sin(x * 0.9 + 1) + 0.05 * Math.sin(x * 3.3)];
function drawSoil(c, x0, x1, ppm, yb, seed) {
  const w = Math.round((x1 - x0) * ppm);
  for (let px = 0; px < w; px++) {
    const x = x0 + px / ppm, [b1, b2] = STRATA(x);
    c.fillStyle = '#4d3a2a'; c.fillRect(px, 0, 1, -b1 * ppm + 1);
    c.fillStyle = '#7b5c3e'; c.fillRect(px, -b1 * ppm, 1, (b1 - b2) * ppm + 1);
    c.fillStyle = '#986243'; c.fillRect(px, -b2 * ppm, 1, (b2 - yb) * ppm + 1);
  }
  const r = rng(seed), n = Math.round((x1 - x0) * (-yb) * 70), h = -yb * ppm;
  for (let i = 0; i < n; i++) {
    const s = (0.4 + r() * 1.6) * ppm / 100;
    c.fillStyle = r() < 0.55 ? `rgba(38,26,16,${0.15 + r() * 0.25})` : `rgba(210,180,140,${0.12 + r() * 0.2})`;
    c.beginPath(); c.ellipse(r() * w, r() * h, s * 2, s * 1.3, r() * 3, 0, 7); c.fill();
  }
}

/* --- section (cut) face of the ground at z = 0 --- */
const SX0 = -6, SX1 = 10, SPPM = 200, SYB = -5.2;
{
  const cw = (SX1 - SX0) * SPPM, ch = -SYB * SPPM;
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const c = cv.getContext('2d');
  const X = x => (x - SX0) * SPPM, Y = y => -y * SPPM;
  drawSoil(c, SX0, SX1, SPPM, SYB, 7);
  const digPath = (rf, yb, ytop) => {
    const ys = sampleYs(yb, ytop); c.beginPath();
    ys.forEach((y, i) => i ? c.lineTo(X(rf(y)), Y(y)) : c.moveTo(X(rf(y)), Y(y)));
    for (let i = ys.length - 1; i >= 0; i--) c.lineTo(X(-rf(ys[i])), Y(ys[i])); c.closePath();
  };
  const rect = (x0, x1, y0, y1) => { c.beginPath(); c.rect(X(x0), Y(y1), (x1 - x0) * SPPM, (y1 - y0) * SPPM); };
  const band = (ax, ay, bx, by, hw, col) => { c.strokeStyle = col; c.lineWidth = 2 * hw * SPPM; c.lineCap = 'butt'; c.beginPath(); c.moveTo(X(ax), Y(ay)); c.lineTo(X(bx), Y(by)); c.stroke(); };
  // concrete structures
  c.fillStyle = '#b8b2a7'; c.strokeStyle = '#7f786d'; c.lineWidth = 4;
  digPath(rOut, YF_O, 0.05); c.fill(); c.stroke();
  [[1.7, 2.6, -4.2, -3.2], [2.5, 4.1, -4.2, 0.05], [5.4, 8.6, -2.0, 0.05], [-5.05, -4.15, -0.7, 0.05]].forEach(r => { rect(...r); c.fill(); c.stroke(); });
  // pipes in section (outer wall, dark bore)
  const pipes = [[-4.6, -0.42, -1.70, -3.56, 0.17, 0.12], [-1.0, -1.7, -1.0, 0.05, 0.075, 0.048], [3.8, -0.62, 5.75, -0.86, 0.09, 0.06]];
  pipes.forEach(p => band(p[0], p[1], p[2], p[3], p[4], '#8c959c'));
  pipes.forEach(p => band(p[0], p[1], p[2], p[3], p[5], '#2c3134'));
  // cut the cavities (open to view)
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
  digPath(rIn, YF_I, 0.06); c.fill();
  [[1.7, 2.75, -4.0, -3.4], [2.7, 3.9, -4.0, 0.06], [5.6, 8.4, -1.8, 0.06], [-4.9, -4.3, -0.5, 0.06]].forEach(r => { rect(...r); c.fill(); });
  c.globalCompositeOperation = 'source-over';
  // cover + water pool in the neck (PFD)
  c.fillStyle = '#b8b2a7'; rect(-NI, NI, COVER_Y0, COVER_Y1); c.fill(); c.strokeStyle = '#7f786d'; c.lineWidth = 3; c.stroke();
  const wg = c.createLinearGradient(0, Y(WATER_Y1), 0, Y(COVER_Y1)); wg.addColorStop(0, '#6aa9d8'); wg.addColorStop(1, '#2f6f9f');
  c.fillStyle = wg; rect(-NI, NI, COVER_Y1, WATER_Y1); c.fill();
  // inner edge lines
  c.strokeStyle = 'rgba(70,62,52,0.9)'; c.lineWidth = 3; digPath(rIn, YF_I, -0.001); c.stroke();
  const t = texFrom(cv);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(SX1 - SX0, -SYB), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, alphaTest: 0.5 }));
  face.position.set((SX0 + SX1) / 2, SYB / 2, 0); face.receiveShadow = true; scene.add(face);
}
/* --- plain soil face either side, slab body --- */
const GX0 = -16, GX1 = 18, GZ0 = -12;
function soilPlane(x0, x1) {
  const ppm = 48, cv = document.createElement('canvas'); cv.width = (x1 - x0) * ppm; cv.height = -SYB * ppm;
  drawSoil(cv.getContext('2d'), x0, x1, ppm, SYB, Math.round(x0 * 13 + 100));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, -SYB), new THREE.MeshStandardMaterial({ map: texFrom(cv), roughness: 0.95 }));
  m.position.set((x0 + x1) / 2, SYB / 2, 0); m.receiveShadow = true; scene.add(m);
}
soilPlane(GX0, SX0); soilPlane(SX1, GX1);
{
  const sideM = M.soilSide, inv = M.invisible;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(GX1 - GX0, -SYB, -GZ0), [sideM, sideM, inv, inv, inv, sideM]);
  slab.position.set((GX0 + GX1) / 2, SYB / 2, GZ0 / 2); scene.add(slab);
}
/* --- ground top (grass) with openings --- */
{
  const ppm = 96, cw = (GX1 - GX0) * ppm, ch = -GZ0 * ppm;
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const c = cv.getContext('2d');
  const X = x => (x - GX0) * ppm, Z = z => (1 + z / -GZ0 * -1) * 0; // unused
  const PZ = z => ch * (1 + z / (-GZ0)); // z=0 -> bottom of image (front), z=GZ0 -> top
  c.fillStyle = '#6f8f48'; c.fillRect(0, 0, cw, ch);
  const r = rng(3);
  for (let i = 0; i < 60000; i++) { c.fillStyle = r() < 0.5 ? `rgba(40,70,25,${0.12 + r() * 0.2})` : `rgba(170,190,110,${0.1 + r() * 0.15})`; c.fillRect(r() * cw, r() * ch, 2 + r() * 4, 2 + r() * 4); }
  // farm field rows
  c.fillStyle = '#6a4a30'; c.fillRect(X(11), PZ(-11.2), 6.8 * ppm, 8.3 * ppm);
  for (let z = -11; z < -3; z += 0.9) { c.fillStyle = 'rgba(40,25,15,0.35)'; c.fillRect(X(11), PZ(z + 0.25), 6.8 * ppm, 0.25 * ppm); }
  // gravel yard path
  c.fillStyle = '#b9ae98'; c.fillRect(X(-3.2), PZ(-1.9), 4.5 * ppm, 1.0 * ppm);
  // concrete rims around openings
  c.fillStyle = '#b8b2a7';
  c.beginPath(); c.arc(X(0), PZ(0), 0.78 * ppm, 0, 7); c.fill();
  [[2.5, 4.1, -1.0], [5.4, 8.6, -2.7], [-5.05, -4.15, -0.75]].forEach(([a, b, z]) => c.fillRect(X(a), PZ(z), (b - a) * ppm, -z * ppm));
  c.globalCompositeOperation = 'destination-out';
  c.beginPath(); c.arc(X(0), PZ(0), NI * ppm, 0, 7); c.fill();
  [[2.7, 3.9, -0.8], [5.6, 8.4, -2.5], [-4.9, -4.3, -0.6]].forEach(([a, b, z]) => c.fillRect(X(a), PZ(z), (b - a) * ppm, -z * ppm + 2));
  c.globalCompositeOperation = 'source-over';
  const top = new THREE.Mesh(new THREE.PlaneGeometry(GX1 - GX0, -GZ0), new THREE.MeshStandardMaterial({ map: texFrom(cv), roughness: 0.95, alphaTest: 0.5 }));
  top.rotation.x = -Math.PI / 2; top.position.set((GX0 + GX1) / 2, 0, GZ0 / 2); top.receiveShadow = true; scene.add(top);
}

/* ---------- underground cavities (back halves) ---------- */
{
  const pts = [new THREE.Vector2(0.001, YF_I)]; sampleYs(YF_I, 0).forEach(y => pts.push(new THREE.Vector2(rIn(y), y)));
  const lathe = new THREE.Mesh(new THREE.LatheGeometry(pts, 56, Math.PI / 2, Math.PI), M.concreteIn);
  lathe.receiveShadow = true; scene.add(lathe);
  box(1.7, 2.75, -4.0, -3.4, -0.6, 0, M.concreteBack, { cast: false });
  box(2.7, 3.9, -4.0, 0, -0.8, 0, M.concreteBack, { cast: false });
  box(5.6, 8.4, -1.8, 0, -2.5, 0, M.concreteBack, { cast: false });
  box(-4.9, -4.3, -0.5, 0, -0.6, 0, M.concreteBack, { cast: false });
  // cover top + water surface in neck (half discs)
  const half = (r, y, m) => { const g = new THREE.CircleGeometry(r, 40, 0, Math.PI); const o = new THREE.Mesh(g, m); o.rotation.x = -Math.PI / 2; o.position.y = y; scene.add(o); return o; };
  half(NI, WATER_Y1, M.water);
}
// dynamic slurry / gas in the digester
const dyn = {
  slurryFace: new THREE.Mesh(new THREE.BufferGeometry(), M.slurry),
  sludgeFace: new THREE.Mesh(new THREE.BufferGeometry(), M.sludge),
  gasFace: new THREE.Mesh(new THREE.BufferGeometry(), M.gasFace),
  slurryVol: new THREE.Mesh(new THREE.BufferGeometry(), M.slurry),
  gasVol: new THREE.Mesh(new THREE.BufferGeometry(), M.gasVol),
};
Object.values(dyn).forEach(o => scene.add(o));
dyn.slurryFace.position.z = 0.004; dyn.sludgeFace.position.z = 0.005; dyn.gasFace.position.z = 0.006;
const SLUDGE_TOP = -3.85;
function regionShape(ya, yb) {
  const ys = sampleYs(ya, yb, 50); const pts = [];
  ys.forEach(y => pts.push(new THREE.Vector2(rIn(y), y)));
  for (let i = ys.length - 1; i >= 0; i--) pts.push(new THREE.Vector2(-rIn(ys[i]), ys[i]));
  return new THREE.ShapeGeometry(new THREE.Shape(pts));
}
function setGeom(o, g) { o.geometry.dispose(); o.geometry = g; }
const chamberSlurry = box(2.7, 3.9, 0, 1, -0.8, 0.004, M.slurry, { cast: false });
chamberSlurry.geometry.translate(0, 0.5, 0);
box(1.7, 2.75, -4.0, -3.4, -0.6, 0.004, M.slurry, { cast: false });
const poolLiquid = box(5.6, 8.4, 0, 1, -2.5, 0.004, M.digestate, { cast: false });
poolLiquid.geometry.translate(0, 0.5, 0);
const pitLiquid = box(-4.9, -4.3, -0.5, -0.3, -0.6, 0.004, M.slurry, { cast: false });

/* ---------- livestock shed + W.C (PFD: W.C, hogpen) ---------- */
box(-11, -3.2, 0, 0.15, -6, -0.4, M.concrete);
box(-11.2, -3.2, 0, 2.7, -6.2, -6.0, M.brick);
box(-11.2, -11.0, 0, 2.7, -6.2, -0.4, M.brick);
box(-8.9, -8.75, 0, 2.5, -6.0, -2.4, M.plaster);
box(-11.0, -10.1, 0, 2.5, -2.55, -2.4, M.plaster); box(-9.3, -8.75, 0, 2.5, -2.55, -2.4, M.plaster);
box(-11.0, -8.75, 2.2, 2.5, -2.55, -2.4, M.plaster);
{
  const roof = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.06, 7.0), M.roof);
  roof.position.set(-7.1, 2.85, -3.2); roof.rotation.x = 0.075; roof.castShadow = true; roof.receiveShadow = true; scene.add(roof);
  [[-3.35, -0.55], [-6.0, -0.55], [-8.8, -0.55], [-3.35, -5.9]].forEach(([x, z]) => box(x - 0.08, x + 0.08, 0.15, 2.62, z - 0.08, z + 0.08, M.wood));
  for (const y of [0.55, 0.95]) box(-8.75, -5.7, y, y + 0.06, -0.6, -0.54, M.wood);
  box(-8.2, -4.2, 0.15, 0.55, -5.9, -5.5, M.concrete); // feed trough
  box(-8.7, -3.3, 0.1, 0.16, -0.6, -0.4, M.dark, { cast: false }); // gutter
  // toilet
  box(-10.65, -10.25, 0.15, 0.55, -4.9, -4.4, M.white); box(-10.7, -10.2, 0.55, 0.95, -5.0, -4.85, M.white);
  pipeRun([V(-10.45, 0.12, -4.4), V(-10.45, 0.12, -0.5), V(-8.7, 0.12, -0.5)], 0.05, M.pipe);
}
function animal(kind, x, z, rot, col) {
  const g = new THREE.Group(); const m = mat(col, 0.85);
  const big = kind === 'cow';
  const r = big ? 0.32 : 0.21, L = big ? 0.95 : 0.45, legH = big ? 0.62 : 0.24;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(r, L, 6, 14), m); body.rotation.z = Math.PI / 2; body.position.y = legH + r * 0.8; g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(big ? 0.42 : 0.24, big ? 0.3 : 0.22, big ? 0.26 : 0.24), m);
  head.position.set(L / 2 + r * 0.9, legH + r * (big ? 1.25 : 0.9), 0); head.rotation.z = big ? -0.35 : -0.1; g.add(head);
  if (big) { const sp = mat(0x2a2522, 0.85); const s = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), sp); s.scale.set(1.2, 0.8, 1); s.position.set(-0.15, legH + r * 1.2, r * 0.7); g.add(s); }
  for (const [dx, dz] of [[-L / 2 + 0.05, -r * 0.6], [-L / 2 + 0.05, r * 0.6], [L / 2 - 0.05, -r * 0.6], [L / 2 - 0.05, r * 0.6]]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(big ? 0.06 : 0.045, big ? 0.05 : 0.04, legH, 8), m); l.position.set(dx, legH / 2, dz); g.add(l);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(x, 0.15, z); g.rotation.y = rot; scene.add(g); return g;
}
animal('cow', -6.9, -3.7, 0.25, 0xe9e4da); animal('cow', -4.8, -4.6, Math.PI - 0.2, 0x9b6a45);
animal('pig', -7.8, -1.7, 0.5, 0xd8a29a); animal('pig', -4.6, -2.4, Math.PI + 0.4, 0xd39a90);
for (const [x, z] of [[-7.4, -1.1], [-5.6, -1.2], [-4.2, -1.4]]) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), M.sludge); d.scale.y = 0.4; d.position.set(x, 0.16, z); scene.add(d); }
// crop residue heap (PFD: crop residues)
{
  const heap = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.straw);
  heap.scale.set(1.2, 0.75, 0.9); heap.position.set(-2.7, 0, -1.6); heap.castShadow = true; scene.add(heap);
  const r = rng(11); for (let i = 0; i < 14; i++) { const s = cylBetween(V(0, 0, 0), V(0.5, 0, 0), 0.012, M.straw, 5); s.position.set(-2.7 + (r() - .5) * 1.2, 0.05 + r() * 0.25, -1.6 + (r() - .5) * 0.8); s.rotation.set(r() * 3, r() * 3, r() * 3); scene.add(s); }
}

/* ---------- kitchen (stove, water heater) ---------- */
box(1.2, 7.0, 0, 0.12, -4.9, -2.0, M.tile);
box(1.2, 7.0, 0, 3.2, -5.2, -4.6, M.plaster);
box(1.2, 1.45, 0, 3.2, -4.6, -2.8, M.plaster);
box(3.9, 4.7, 1.45, 2.3, -4.61, -4.59, M.glass, { cast: false });
box(3.0, 6.0, 0.12, 0.85, -4.55, -3.75, mat(0x8b6f55, 0.7)); box(2.95, 6.05, 0.85, 0.9, -4.6, -3.7, mat(0xd8d2c8, 0.5));
box(3.25, 3.75, 0.86, 0.92, -4.4, -3.95, mat(0x9aa3a8, 0.3, 0.6)); // basin
// stove
box(4.7, 5.5, 0.9, 1.0, -4.38, -3.92, M.steel);
const burners = [4.92, 5.28].map(x => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.035, 20), M.black); b.position.set(x, 1.017, -4.15); scene.add(b); return b; });
{ const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.16, 24), mat(0x51575c, 0.35, 0.6)); pot.position.set(5.28, 1.12, -4.15); pot.castShadow = true; scene.add(pot); }
for (const x of [4.85, 5.35]) { const k = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 12), M.black); k.rotation.x = Math.PI / 2; k.position.set(x, 0.95, -3.91); scene.add(k); }
// water heater
box(2.35, 2.85, 1.78, 2.55, -4.6, -4.33, M.white);
const heaterWin = box(2.52, 2.68, 1.95, 2.07, -4.33, -4.325, mat(0x111111, 0.4, 0, { emissive: 0x000000 }), { cast: false });
box(2.48, 2.72, 2.3, 2.42, -4.33, -4.326, mat(0x26323a, 0.4), { cast: false });
pipeRun([V(2.6, 2.55, -4.47), V(2.6, 3.15, -4.47)], 0.06, M.steel);

/* ---------- generator + lighting + farm ---------- */
box(9.1, 10.7, 0, 0.12, -2.4, -1.25, M.concrete);
box(9.2, 10.6, 0.12, 0.22, -2.25, -1.4, M.dark);
const genGroup = new THREE.Group(); scene.add(genGroup);
{
  const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; genGroup.add(o); return o; };
  add(new THREE.BoxGeometry(0.75, 0.6, 0.62), M.green, 9.75, 0.53, -1.83);
  add(new THREE.BoxGeometry(0.55, 0.12, 0.5), M.dark, 9.75, 0.89, -1.83);
  const alt = add(new THREE.CylinderGeometry(0.27, 0.27, 0.6, 24), mat(0x7f8a91, 0.4, 0.6), 10.35, 0.5, -1.83); alt.rotation.z = Math.PI / 2;
  add(new THREE.BoxGeometry(0.28, 0.32, 0.06), M.dark, 10.4, 0.98, -1.5);
  add(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: 0x55dd66 }), 10.33, 1.03, -1.465);
  pipeRun([V(9.55, 0.7, -2.1), V(9.55, 1.15, -2.1), V(9.25, 1.3, -2.1)], 0.04, M.dark, genGroup);
  for (const x of [9.3, 10.65]) for (const z of [-2.2, -1.45]) add(new THREE.BoxGeometry(0.04, 0.9, 0.04), M.dark, x, 0.65, z);
  add(new THREE.BoxGeometry(1.4, 0.04, 0.04), M.dark, 9.97, 1.1, -2.2); add(new THREE.BoxGeometry(1.4, 0.04, 0.04), M.dark, 9.97, 1.1, -1.45);
}
const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 6), mat(0x22272b, 0.5)); fan.rotation.z = Math.PI / 2; fan.position.set(9.34, 0.53, -1.83); scene.add(fan);
for (const x of [10.95, 16.4]) box(x - 0.07, x + 0.07, 0, 3.4, -1.87, -1.73, M.wood);
pipeRun([V(10.4, 1.0, -1.5), V(10.95, 1.0, -1.5), V(10.95, 3.25, -1.75), V(16.4, 3.25, -1.75)], 0.014, M.black);
const BULB_X = [12.2, 13.4, 14.6, 15.8];
const bulbMat = new THREE.MeshStandardMaterial({ color: 0xf3efe2, roughness: 0.3, emissive: 0xffd76a, emissiveIntensity: 0 });
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,240,190,1)'); g.addColorStop(0.25, 'rgba(255,215,110,0.55)'); g.addColorStop(1, 'rgba(255,200,80,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return texFrom(c); })();
const bulbGlows = BULB_X.map(x => {
  pipeRun([V(x, 3.25, -1.75), V(x, 2.95, -1.75)], 0.012, M.black);
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), bulbMat); b.position.set(x, 2.85, -1.75); scene.add(b);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  s.scale.set(1.3, 1.3, 1); s.position.copy(b.position); scene.add(s); return s;
});
{
  const geo = new THREE.IcosahedronGeometry(0.3, 0); const r = rng(21);
  const list = []; for (let z = -10.6; z < -3.3; z += 0.9) for (let x = 11.4; x < 17.6; x += 0.75) list.push([x + (r() - .5) * 0.15, z + 0.38, 0.75 + r() * 0.5]);
  const im = new THREE.InstancedMesh(geo, M.cropGreen, list.length); const d = new THREE.Object3D(); const col = new THREE.Color();
  list.forEach(([x, z, s], i) => { d.position.set(x, 0.22 * s, z); d.scale.set(s, s * 0.85, s); d.rotation.set(r(), r() * 3, r()); d.updateMatrix(); im.setMatrixAt(i, d.matrix); im.setColorAt(i, col.setHSL(0.27 + r() * 0.05, 0.45, 0.3 + r() * 0.08)); });
  im.castShadow = true; im.receiveShadow = true; scene.add(im);
}
for (const [x, z, s] of [[-13, -10, 1.2], [-9.5, -10.8, 1.0], [5.5, -10.5, 1.3], [9.5, -9.8, 1.0], [-14.5, -4, 0.9], [-2, -10.6, 1.1]]) {
  box(x - 0.1, x + 0.1, 0, 1.6 * s, z - 0.1, z + 0.1, M.wood);
  const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1 * s, 1), mat(0x4c7a34, 0.85, 0, { flatShading: true })); c.position.set(x, 2.2 * s, z); c.castShadow = true; scene.add(c);
}

/* ---------- gas piping (PFD sequence) ---------- */
const PR = 0.05, ZL = -0.6, YL = 1.9;
const P = {
  riserUp: [V(-1.0, -0.02, 0), V(-1.0, 0.25, 0), V(-1.0, 0.25, ZL), V(-1.0, YL, ZL), V(1.43, YL, ZL)],
  main1: [V(1.77, YL, ZL), V(5.1, YL, ZL)],
  main2: [V(5.1, YL, ZL), V(9.55, YL, ZL), V(9.55, YL, -1.25), V(9.55, 0.95, -1.25), V(9.55, 0.83, -1.55)],
  heater: [V(2.6, YL, ZL), V(2.6, YL, -3.95), V(2.6, 1.5, -3.95), V(2.6, 1.5, -4.47), V(2.6, 1.78, -4.47)],
  stove: [V(5.1, YL, ZL), V(5.1, YL, -3.3), V(5.1, 0.97, -3.3), V(5.1, 0.97, -3.92)],
  cold: [V(2.42, 0.9, -4.6), V(2.42, 0.9, -4.47), V(2.42, 1.78, -4.47)],
  hot: [V(2.78, 1.78, -4.47), V(2.78, 1.32, -4.47), V(3.5, 1.32, -4.47), V(3.5, 1.32, -4.2), V(3.5, 1.18, -4.2)],
  elec: [V(10.4, 1.0, -1.5), V(10.95, 1.0, -1.5), V(10.95, 3.25, -1.75), V(16.4, 3.25, -1.75)],
};
pipeRun(P.riserUp, PR); pipeRun(P.main1, PR); pipeRun(P.main2, PR); pipeRun(P.heater, 0.035); pipeRun(P.stove, 0.035);
pipeRun(P.cold, 0.03, mat(0x5b86a8, 0.4, 0.4)); pipeRun(P.hot, 0.03, mat(0xb06a3a, 0.4, 0.5));
pipeRun([V(1.43, YL, ZL), V(1.77, YL, ZL)], PR);
for (const x of [1.15, 4.3, 9.1]) { box(x - 0.035, x + 0.035, 0, YL - 0.05, ZL - 0.035, ZL + 0.035, M.dark); box(x - 0.08, x + 0.08, YL - 0.07, YL - 0.05, ZL - 0.08, ZL + 0.08, M.dark); }
box(-1.25, -0.75, 0, 0.05, -0.85, -0.35, M.concrete);
// desulfurizer
{
  const d = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.78, 24), mat(0x557587, 0.45, 0.4)); d.position.set(1.6, 1.78, ZL); d.castShadow = true; scene.add(d);
  for (const y of [1.39, 2.17]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 24), M.steel); f.position.set(1.6, y, ZL); scene.add(f); }
}
// gas meter with dial
const meterNeedle = (() => {
  box(0.14, 0.46, 1.68, 2.08, ZL - 0.13, ZL + 0.13, mat(0x6d8291, 0.5, 0.3));
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.1, 32), M.white); face.position.set(0.3, 1.9, ZL + 0.132); scene.add(face);
  const n = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.085, 0.004), M.red); n.geometry.translate(0, 0.04, 0); n.position.set(0.3, 1.9, ZL + 0.136); scene.add(n); return n;
})();
// pressure gauge on stove branch
const gaugeNeedle = (() => {
  pipeRun([V(5.1, 1.55, -3.3), V(5.1, 1.55, -3.18)], 0.015, M.brass);
  const bz = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 32), M.dark); bz.rotation.x = Math.PI / 2; bz.position.set(5.1, 1.55, -3.16); scene.add(bz);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.085, 32), M.white); face.position.set(5.1, 1.55, -3.138); scene.add(face);
  const n = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.07, 0.004), M.red); n.geometry.translate(0, 0.032, 0); n.position.set(5.1, 1.55, -3.134); scene.add(n); return n;
})();
// valves: open lever is parallel to the pipe
/* ---------- valves (open time in seconds) ---------- */
valve(V(-1.0, 1.0, ZL), V(0, 1, 0), V(0, 0, 1), { open: 49.4 }); // riser
valve(V(0.9, YL, ZL), V(1, 0, 0), V(0, 1, 0), { open: 49.6 }); // meter
valve(V(2.6, YL, -2.6), V(0, 0, -1), V(0, 1, 0), { open: 60.6 }); // heater
valve(V(5.1, 1.2, -3.3), V(0, -1, 0), V(0, 0, 1), { open: 58.0 }); // stove
valve(V(9.55, YL, -0.95), V(0, 0, -1), V(0, 1, 0), { open: 64.3 }); // gen

/* ---------- flow indicators ---------- */
const SR = PR * 1.3;
sleeve(P.riserUp, SR, 'dirty', 49.5);
sleeve(P.main1, SR, 'clean', 49.9);
sleeve(P.stove, 0.035 * 1.35, 'clean', 58.1);
sleeve(P.heater, 0.035 * 1.35, 'clean', 60.7);
sleeve(P.main2, SR, 'clean', 64.4);
sleeve(P.cold, 0.04, 'water', 61.0);
sleeve(P.hot, 0.04, 'hot', 61.2);
sleeve(P.elec, 0.03, 'elec', 65.0);

/* ---------- flames, heat ---------- */
const flameMat = new THREE.MeshBasicMaterial({ color: 0x5a8dff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
const flames = [];
burners.forEach((b, bi) => { for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const f = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.07, 6), flameMat); f.position.set(b.position.x + Math.cos(a) * 0.07, 1.06, b.position.z + Math.sin(a) * 0.07); f.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); scene.add(f); flames.push({ f, bi, i }); } });
const heatTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,140,60,0.9)'); g.addColorStop(1, 'rgba(255,120,40,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return texFrom(c); })();
const heatPuffs = []; for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heatTex, transparent: true, depthWrite: false, opacity: 0 })); scene.add(s); heatPuffs.push(s); }
const tapStream = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 8), new THREE.MeshStandardMaterial({ color: 0x9cc8ea, transparent: true, opacity: 0.0, roughness: 0.1 }));
tapStream.position.set(3.5, 1.03, -4.2); scene.add(tapStream);
const heaterGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: heatTex, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }));
heaterGlow.position.set(2.6, 2.01, -4.3); heaterGlow.scale.set(0.45, 0.45, 1); scene.add(heaterGlow);

/* ---------- digestate route to the field (indicative) ---------- */
const digArrow = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = 'rgba(110,72,36,0.97)'; for (let i = 0; i < 2; i++) { x.beginPath(); const o = i * 128; x.moveTo(o + 20, 8); x.lineTo(o + 70, 32); x.lineTo(o + 20, 56); x.lineTo(o + 45, 32); x.closePath(); x.fill(); }
  const t = texFrom(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(1, 1);
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false });
  // indicative route: pool -> past the generator -> field
  const pts = [V(8.8, 0.03, -0.7), V(11.7, 0.03, -0.7), V(12.4, 0.03, -2.8)]; let cum = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = a.distanceTo(b);
    const geo = new THREE.PlaneGeometry(L, 0.7); const uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (cum + uv.getX(k) * L) / 1.2);
    const o = new THREE.Mesh(geo, m); o.rotation.x = -Math.PI / 2;
    const g = new THREE.Group(); g.add(o); g.position.copy(a).add(b).multiplyScalar(0.5); g.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); scene.add(g); cum += L;
  }
  return { m, t };
})();
const fieldPatches = (() => {
  const m = new THREE.MeshStandardMaterial({ color: 0x4a3420, transparent: true, opacity: 0, roughness: 0.9, depthWrite: false });
  const r = rng(33); const im = new THREE.InstancedMesh(new THREE.CircleGeometry(0.32, 14), m, 40); const d = new THREE.Object3D();
  for (let i = 0; i < 40; i++) { d.position.set(11.6 + r() * 5.8, 0.012, -10.4 + r() * 7); d.rotation.x = -Math.PI / 2; d.updateMatrix(); im.setMatrixAt(i, d.matrix); }
  scene.add(im); return m;
})();

/* ---------- particles ---------- */
const sph = new THREE.IcosahedronGeometry(1, 1);
const pm = new THREE.MeshStandardMaterial({ roughness: 0.6 });
const gm = new THREE.MeshBasicMaterial({ toneMapped: false });
const FEED = particles(120, sph, pm), HOP = particles(24, sph, pm), MIX = particles(150, sph, pm);
const BUB = particles(60, sph, gm), RIS = particles(14, sph, gm), OVF = particles(14, sph, pm);
const MIC = particles(70, new THREE.CapsuleGeometry(0.012, 0.03, 3, 6), new THREE.MeshStandardMaterial({ color: 0x8fb35a, roughness: 0.5, emissive: 0x2c4a10 }));
const tmpV = new THREE.Vector3();
const feedPath = makePath([V(-10.45, 0.18, -4.3), V(-10.45, 0.18, -0.5), V(-4.6, 0.18, -0.5), V(-4.6, -0.05, -0.3), V(-4.6, -0.42, 0.035), V(-1.70, -3.56, 0.035), V(-1.0, -3.75, 0.035)]);
const riserPath = makePath([V(-1.0, -1.5, 0.035), V(-1.0, 0.02, 0.035)]);
const ovfPath = makePath([V(3.8, -0.62, 0.04), V(5.75, -0.86, 0.04), V(6.1, -1.05, 0.04)]);
{
  const r = rng(5);
  initCols(FEED, i => i % 9 === 0 ? 0x8a9b5a : [0x5b3c22, 0x6e4a2a, 0x4a3019, 0x7a5734][i % 4]);
  initCols(HOP, i => [0xc7a75a, 0x9bb15c, 0xb59a52][i % 3]);
  initCols(MIX, i => [0x9c8a4e, 0x3a2614, 0x8a6a44, 0xb39a60][i % 4]);
  initCols(BUB, () => 0xffd24a); initCols(RIS, () => 0xffd24a);
  initCols(OVF, i => [0x5b3c22, 0x7a5734][i % 2]);
}
const R = (() => { const r = rng(99); return Array.from({ length: 400 }, () => r()); })();

/* ---------- state over time ---------- */
const gasG = t => 0.15 * sstep(20, 36, t) + 0.85 * sstep(41.5, 47.5, t);   // dome gas inventory (0..1)
const levD = t => lerp(-2.2, -2.95, gasG(t));     // slurry level in digester
const levC = t => lerp(-2.2, -0.62, gasG(t));     // level in outlet chamber (overflow at -0.62)
const levP = t => -1.25 + 0.35 * sstep(47, 76, t);

function updateWorld(t) {
  const h = levD(t), hc = levC(t), g = gasG(t);
  // digester contents
  setGeom(dyn.sludgeFace, regionShape(YF_I, Math.min(SLUDGE_TOP, h)));
  setGeom(dyn.slurryFace, regionShape(SLUDGE_TOP, h));
  setGeom(dyn.gasFace, regionShape(h, COVER_Y0));
  {
    const ys = sampleYs(YF_I, h, 40); const pts = [new THREE.Vector2(0.001, YF_I)]; ys.forEach(y => pts.push(new THREE.Vector2(rIn(y) * 0.995, y))); pts.push(new THREE.Vector2(0.001, h));
    setGeom(dyn.slurryVol, new THREE.LatheGeometry(pts, 40, Math.PI / 2, Math.PI));
    const gy = sampleYs(h + 0.02, COVER_Y0, 40); const gp = [new THREE.Vector2(0.001, h + 0.02)]; gy.forEach(y => gp.push(new THREE.Vector2(rIn(y) * 0.99, y))); gp.push(new THREE.Vector2(0.001, COVER_Y0));
    setGeom(dyn.gasVol, new THREE.LatheGeometry(gp, 40, Math.PI / 2, Math.PI));
  }
  M.gasFace.opacity = 0.12 + 0.3 * g; M.gasVol.opacity = 0.06 + 0.16 * g;
  chamberSlurry.position.y = -4.0; chamberSlurry.scale.y = hc + 4.0; chamberSlurry.geometry.computeBoundingSphere();
  poolLiquid.position.y = -1.8; poolLiquid.scale.y = levP(t) + 1.8;
  pitLiquid.visible = t > 5.5 && t < 24;

  // feed stream: toilet -> gutter -> inlet pit -> inlet pipe -> digester
  {
    const T = 7.5, N = FEED.count;
    for (let k = 0; k < N; k++) {
      const s = frac(t / T + k / N + R[k] * 0.01), te = t - s * T;
      const vis = te > 5.6 && te < 21.5;
      const p = feedPath.at(s * feedPath.total, tmpV);
      const j = (R[k + 10] - 0.5) * 0.09;
      setP(FEED, k, p.x + (s < 0.6 ? 0 : j * 0.3), p.y + (s > 0.6 ? j : 0), p.z + (s < 0.55 ? j : 0), vis ? 0.035 + R[k + 20] * 0.03 : 0);
    }
    FEED.instanceMatrix.needsUpdate = true;
  }
  // crop residues hop from heap into inlet pit
  for (let k = 0; k < HOP.count; k++) {
    const T = 1.4, s = frac(t / T + k / HOP.count), te = t - s * T, vis = te > 9.6 && te < 14.2;
    const a = V(-2.75 + (R[k] - .5) * 0.5, 0.35, -1.6 + (R[k + 1] - .5) * 0.4), b = V(-4.6, -0.1, -0.3);
    const x = lerp(a.x, b.x, s), z = lerp(a.z, b.z, s), y = lerp(a.y, b.y, s) + Math.sin(Math.PI * s) * 0.9;
    setP(HOP, k, x, y, z, vis ? 0.05 : 0, vis ? 0.016 : 0, R[k + 2] * 6);
  }
  HOP.instanceMatrix.needsUpdate = true;
  // slurry circulation (schematic) inside the section
  {
    const top = h - 0.12, bot = YF_I + 0.1, mid = (top + bot) / 2, half = (top - bot) / 2;
    for (let k = 0; k < MIX.count; k++) {
      const a = 0.25 + 0.75 * R[k], ph = R[k + 150] * 6.283, w = 0.08 + 0.1 * R[k + 300];
      const ang = ph + t * w * (k % 5 === 0 ? -1 : 1);
      const yN = clamp(a * Math.sin(ang), -1, 1), y = mid + half * yN;
      let x = 1.6 * a * Math.cos(ang); const lim = rIn(y) - 0.12; x = clamp(x, -lim, lim);
      const s = (k % 4 === 0 ? 0.045 : 0.03) * (0.7 + 0.6 * R[k + 40]);
      setP(MIX, k, x, y, 0.012, s, k % 4 === 0 ? s * 0.35 : s, ang);
    }
    MIX.instanceMatrix.needsUpdate = true;
  }
  // microorganisms (schematic, scene 4)
  {
    const v = sstep(23.6, 25.0, t) * (1 - sstep(40.3, 41, t));
    for (let k = 0; k < MIC.count; k++) {
      const bx = (R[k] * 2 - 1) * 1.45, by = YF_I + 0.25 + R[k + 70] * (h - YF_I - 0.45);
      const x = bx + 0.05 * Math.sin(t * 1.3 + k), y = by + 0.04 * Math.cos(t * 1.1 + k * 1.7);
      setP(MIC, k, x, y, 0.02, v, v, t * 0.8 + k);
    }
    MIC.instanceMatrix.needsUpdate = true;
  }
  // biogas bubbles rising to the surface
  {
    const inten = sstep(18, 25, t);
    for (let k = 0; k < BUB.count; k++) {
      const y0 = YF_I + 0.15 + R[k + 5] * 1.1, x0 = (R[k + 6] * 2 - 1) * 1.35, v = 0.22 + 0.25 * R[k + 7];
      const L = -2.15 - y0, y = y0 + frac(t * v / L + R[k + 8]) * L;
      const vis = k / BUB.count < inten && y < h - 0.02;
      const s = 0.014 + 0.016 * R[k + 9];
      setP(BUB, k, x0 + 0.06 * Math.sin(t * 3 + k), y, 0.02, vis ? s : 0);
    }
    BUB.instanceMatrix.needsUpdate = true;
  }
  // gas leaving through the riser (after main valve opens)
  {
    const on = sstep(49.4, 50.0, t);
    for (let k = 0; k < RIS.count; k++) { const p = riserPath.at(frac(t * 0.55 + k / RIS.count) * riserPath.total, tmpV); setP(RIS, k, p.x, p.y, p.z, on * 0.03); }
    RIS.instanceMatrix.needsUpdate = true;
  }
  // digestate overflow to storage pool
  {
    const on = sstep(46.8, 47.6, t);
    for (let k = 0; k < OVF.count; k++) { const p = ovfPath.at(frac(t * 0.35 + k / OVF.count) * ovfPath.total, tmpV); setP(OVF, k, p.x, p.y, p.z, on * 0.035); }
    OVF.instanceMatrix.needsUpdate = true;
  }
  // meters
  meterNeedle.rotation.z = -Math.max(0, t - 49.6) * 1.1;
  gaugeNeedle.rotation.z = lerp(1.9, -0.4, g);
  // stove + heater + generator + lamps
  const stoveOn = sstep(58.2, 58.8, t), heaterOn = sstep(60.8, 61.4, t), genOn = sstep(64.4, 64.9, t), lampOn = sstep(65.4, 66.0, t);
  flames.forEach(({ f, bi, i }) => { const fl = 0.85 + 0.25 * Math.sin(t * 23 + i * 1.7 + bi); const s = stoveOn * fl; f.scale.set(s || 1e-4, s || 1e-4, s || 1e-4); });
  heatPuffs.forEach((s, i) => { const p = frac(t * 0.35 + i / heatPuffs.length); s.position.set(5.28 + 0.06 * Math.sin(i * 2 + t), 1.25 + p * 0.7, -4.15); s.scale.setScalar(0.18 + p * 0.25); s.material.opacity = stoveOn * 0.45 * Math.sin(Math.PI * p); });
  heaterGlow.material.opacity = heaterOn * (0.8 + 0.15 * Math.sin(t * 17));
  heaterWin.material.emissive.setRGB(heaterOn * 0.25, heaterOn * 0.45, heaterOn * 1.0);
  tapStream.material.opacity = heaterOn * 0.75;
  fan.rotation.x = t * 40 * genOn; genGroup.position.y = genOn * 0.004 * Math.sin(t * 90);
  bulbMat.emissiveIntensity = lampOn * 2.2; bulbGlows.forEach((s, i) => s.material.opacity = lampOn * (0.85 + 0.05 * Math.sin(t * 9 + i)));
  // digestate to field (indicative)
  digArrow.m.opacity = 0.9 * sstep(71.0, 71.8, t); digArrow.t.offset.x = -t * 0.6;
  fieldPatches.opacity = 0.75 * sstep(72.5, 75.0, t);
}

/* ---------- timeline ---------- */
const SCENES = [
  { t0: 0, t1: 5, name: 'Overview', keys: [[[17, 14, 23], [3, -0.6, -3.2]], [[11, 12, 24], [2.5, -0.8, -3.2]]] },
  { t0: 5, t1: 15, name: 'Feedstock', keys: [[[-13.5, 5.6, 8.5], [-7, 0.5, -2.6]], [[-9.5, 4.6, 8.0], [-5.6, 0.2, -1.8]], [[-6.0, 3.4, 7.2], [-3.9, -0.2, -0.9]]] },
  { t0: 15, t1: 23, name: 'Feeding the digester', keys: [[[-4.2, 1.6, 8.4], [-2.8, -1.6, -0.2]], [[-1.2, 0.6, 8.0], [-0.6, -2.5, -0.3]]] },
  { t0: 23, t1: 41, name: 'Anaerobic digestion', keys: [[[3.3, 0.6, 10.2], [2.85, -2.35, -0.5]], [[3.1, 0.2, 9.2], [2.75, -2.4, -0.5]]] },
  { t0: 41, t1: 49, name: 'Gas collection and storage', keys: [[[2.6, 0.9, 9.0], [1.4, -1.9, -0.4]], [[1.0, 1.6, 8.6], [1.2, -1.7, -0.4]]] },
  { t0: 49, t1: 57, name: 'Gas cleaning', keys: [[[-2.6, 2.0, 4.6], [-0.4, 1.0, -0.6]], [[2.8, 2.6, 4.4], [0.9, 1.55, -0.7]]] },
  { t0: 57, t1: 69, name: 'Energy use', ease: u => u < 0.5 ? easeIO(u / 0.5) * 0.33 : u < 0.62 ? 0.33 + easeIO((u - 0.5) / 0.12) * 0.34 : 0.67 + easeIO((u - 0.62) / 0.38) * 0.33, keys: [[[3.6, 3.9, 2.6], [3.9, 1.15, -4.0]], [[4.3, 3.7, 2.2], [4.0, 1.1, -4.0]], [[9.0, 3.1, 5.6], [11.0, 1.6, -2.2]], [[11.8, 3.4, 6.8], [12.4, 1.9, -2.2]]] },
  { t0: 69, t1: 76, name: 'Digestate recovery', keys: [[[5.0, 2.2, 8.0], [5.2, -0.9, -1.2]], [[8.2, 6.6, 8.2], [10.4, -0.4, -3.6]]] },
  { t0: 76, t1: 81, name: 'The complete system', keys: [[[2.0, 19, 27], [3.4, -1.6, -4.2]], [[7.0, 18.5, 26.5], [3.6, -1.6, -4.2]]] },
];
const sceneAt = t => SCENES.findIndex(s => t >= s.t0 && t < s.t1) < 0 ? SCENES.length - 1 : SCENES.findIndex(s => t >= s.t0 && t < s.t1);
const curves = SCENES.map(s => ({
  p: new THREE.CatmullRomCurve3(s.keys.map(k => V(...k[0])), false, 'centripetal'),
  q: new THREE.CatmullRomCurve3(s.keys.map(k => V(...k[1])), false, 'centripetal')
}));
// scene 7 holds on the kitchen, then moves to the generator
const LABELS = [
  // [t0, t1, text, anchor, dx, dy, colour]
  [0.6, 4.7, 'Animal shed (hogpen) + W.C', [-7.5, 2.95, -3], -60, -70, C.feed],
  [0.9, 4.7, 'Fixed-dome digester', [0, -1.0, 0.05], -40, 150, C.slurry],
  [1.2, 4.7, 'Kitchen: stove + water heater', [4.2, 3.2, -4.7], 30, -60, C.heat],
  [1.5, 4.7, 'Generator + lighting', [12.5, 3.3, -1.8], 40, -60, C.elec],
  [1.8, 4.7, 'Farm crops', [15, 0.8, -7], 40, -40, C.feed],
  [5.8, 14.7, 'Wastewater from the W.C', [-10.45, 0.5, -2.0], -40, -90, C.water],
  [6.6, 14.7, 'Animal manure', [-6.6, 0.4, -1.2], 40, -110, C.slurry],
  [9.6, 14.7, 'Crop residues', [-2.7, 0.55, -1.6], 60, -80, C.feed],
  [11.2, 14.7, 'Inlet', [-4.6, 0.0, -0.3], 70, 60, C.equip],
  [15.6, 22.7, 'Inlet pipe (gravity flow)', [-3.15, -2.0, 0.05], -60, 80, C.equip],
  [16.8, 22.7, 'Underground digester', [0.6, -3.2, 0.05], 120, 90, C.slurry],
  [24.0, 40.7, 'Gas holder (dome space)', [0.95, -1.75, 0.05], 150, -70, C.gas],
  [24.6, 40.7, 'Crop residues', [-1.25, -3.3, 0.05], -90, -20, C.feed],
  [25.2, 40.7, 'Animal wastes', [-1.2, -4.15, 0.05], -90, 30, C.slurry],
  [25.8, 40.7, 'Microorganisms (schematic)', [0.55, -3.55, 0.05], 90, 70, C.feed],
  [41.6, 48.7, 'Biogas under the dome', [-0.5, -1.95, 0.05], -150, 70, C.gas],
  [42.2, 48.7, 'Cover', [0.0, -0.52, 0.05], -160, -30, C.equip],
  [42.6, 48.7, 'Water pool (seal)', [0.0, -0.25, 0.05], 150, -60, C.water],
  [43.0, 48.7, 'Gas pipe', [-1.0, -0.8, 0.05], -90, -40, C.gas],
  [44.8, 48.7, 'Outlet chamber', [3.3, -1.6, 0.05], 90, 40, C.slurry],
  [49.6, 56.7, 'Valve', [-1.0, 1.08, ZL], -70, -50, C.equip],
  [50.2, 56.7, 'Gas meter', [0.3, 2.1, ZL], -40, -80, C.equip],
  [50.8, 56.7, 'Valve', [0.9, 2.05, ZL], 20, -110, C.equip],
  [51.6, 56.7, 'Desulfurizer: removes H₂S', [1.6, 1.5, ZL], 70, 60, C.gas],
  [57.6, 62.9, 'Pressure gauge', [5.1, 1.55, -3.15], 70, -40, C.equip],
  [58.6, 62.9, 'Stove: cooking heat', [5.1, 1.05, -4.15], 60, 70, C.heat],
  [60.6, 62.9, 'Water heater', [2.6, 2.4, -4.4], -60, -60, C.heat],
  [64.0, 68.7, 'Gas engine generator', [9.9, 0.95, -1.85], -60, -80, C.equip],
  [65.6, 68.7, 'Electricity for lighting', [13.4, 2.85, -1.75], 40, -90, C.elec],
  [69.6, 72.6, 'Outlet', [3.3, -0.9, 0.05], -80, -60, C.slurry],
  [70.2, 75.7, 'Storage pool (digestate)', [7.0, -1.1, 0.05], 70, -40, C.slurry],
  [71.6, 75.7, 'To farm crops (fertiliser)', [10.6, 0.05, -0.7], 90, 70, C.slurry],
  [76.5, 80.6, 'Waste in', [-7.5, 2.95, -3], -40, -70, C.feed],
  [76.9, 80.6, 'Cooking heat + hot water', [4.2, 3.2, -4.7], -20, -80, C.heat],
  [77.3, 80.6, 'Electricity', [14.0, 3.3, -1.8], -40, -110, C.elec],
  [77.7, 80.6, 'Organic fertiliser', [15.5, 0.8, -8], 50, -30, C.slurry],
];
const CAPTIONS = [
  [0.5, 4.8, 'A household fixed-dome biogas system, shown as a 3D walkthrough of its process flow diagram.'],
  [5.4, 10.0, 'Manure from the animal shed and wastewater from the toilet are the main feedstock.'],
  [10.0, 14.7, 'Crop residues are added too. Everything flows into the inlet.'],
  [15.4, 19.2, 'The mixture runs by gravity down the inlet pipe into the underground digester.'],
  [19.2, 22.7, 'This simple design has no shredders, pumps or mixing tanks.'],
  [23.4, 28.0, 'Inside the sealed digester there is no oxygen. Microorganisms break the waste down in four stages.'],
  [28.0, 32.0, 'Hydrolysis splits large molecules into sugars, amino acids and fatty acids.'],
  [32.0, 36.0, 'Acidogenesis and acetogenesis turn these into acids, acetate, hydrogen and carbon dioxide.'],
  [36.0, 40.7, 'Methanogenic archaea then produce biogas: mainly methane and carbon dioxide.'],
  [41.4, 45.0, 'The biogas collects under the dome, which acts as the gas holder.'],
  [45.0, 48.7, 'As gas pressure builds, it pushes slurry up into the outlet chamber. This is how a fixed dome stores gas.'],
  [49.4, 53.0, 'When the valve opens, gas passes the gas meter and then the desulfurizer.'],
  [53.0, 56.7, 'Hydrogen sulphide is removed. The gas is cleaned, not upgraded: carbon dioxide stays in.'],
  [57.4, 60.4, 'A pressure gauge watches the line. Valves send gas to the stove for cooking,'],
  [60.4, 63.6, 'to the water heater for hot water,'],
  [63.6, 68.7, 'and to a gas engine generator that makes electricity for lighting.'],
  [69.4, 72.8, 'Digested slurry overflows from the outlet into the storage pool.'],
  [72.8, 75.7, 'This digestate goes to the farm crops as fertiliser, when its quality is suitable.'],
  [76.4, 80.6, 'Waste in. Cooking heat, hot water, electricity and fertiliser out.'],
];
const STAGES = [
  ['Hydrolysis', 'Carbohydrates, proteins, fats → sugars, amino acids, fatty acids', 28.0, 32.0],
  ['Acidogenesis', '→ volatile fatty acids, alcohols, H₂, CO₂', 32.0, 34.0],
  ['Acetogenesis', '→ acetate, H₂, CO₂', 34.0, 36.0],
  ['Methanogenesis', '→ CH₄ + CO₂ (biogas)', 36.0, 40.8],
];
return {
  title: 'From Waste to Energy',
  subtitle: 'Household fixed-dome biogas system \u00b7 3D process walkthrough',
  duration: 81,
  scenes: SCENES, labels: LABELS, captions: CAPTIONS,
  steps: { t0: 24.2, t1: 40.9, heading: 'Four stages of anaerobic digestion', items: STAGES },
  legend: {
    items: [['Feedstock', C.feed], ['Slurry / digestate', C.slurry], ['Biogas', C.gas], ['Water', C.water], ['Heat', C.heat], ['Electricity', C.elec]],
    windows: [[0.8, 4.8, 'right'], [76.6, 81, 'left', 560]],
  },
  thumb: { t: 47.5, camera: [[-2.3, 0.6, 8.8], [-2.5, -2.1, -0.4]], lines: ['From Waste', 'to Energy'], sub: 'How a fixed-dome biogas plant works' },
  audio: { hum: [[64.3, 69, 1.0], [69, 81, 0.2]] },
  update: updateWorld,
};
}
