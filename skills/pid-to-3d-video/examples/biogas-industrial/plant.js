/* Industrial anaerobic digestion (biogas) plant: worked example for pid-to-3D-video.
 * Process order follows the source PFD (household fixed-dome biogas system), scaled up
 * to an industrial facility. Units not in the PFD carry an "illustrative" tag.
 */
export default function (api) {
const { THREE, scene, M, C, V, mat, texFrom, clamp, lerp, sstep, easeIO, frac, rng, win,
  box, cylBetween, pipeRun, vcyl, makePath, valve, sleeve, particles, setP, initCols } = api;
api.configure({ scale: 'industrial' });

/* ---------- plant-specific materials ---------- */
const claddingTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 8; const x = c.getContext('2d'); x.fillStyle = '#9aa69a'; x.fillRect(0, 0, 64, 8); x.fillStyle = '#7f8b80'; x.fillRect(0, 0, 6, 8); x.fillStyle = '#b3beb2'; x.fillRect(6, 0, 3, 8); const t = texFrom(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
M.solids = mat(0x4a3420, 0.95);
M.gasFace = new THREE.MeshBasicMaterial({ color: 0xf4c430, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
M.waste = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#6b5a37'; x.fillRect(0, 0, 256, 256);
  const r = rng(8); const cols = ['#5f8a33', '#8aa63c', '#a8792f', '#4d3520', '#c9a45a', '#7d4b2a', '#d1c39a'];
  for (let i = 0; i < 2600; i++) { x.fillStyle = cols[i % cols.length]; x.beginPath(); x.ellipse(r() * 256, r() * 256, 2 + r() * 5, 1 + r() * 3, r() * 3, 0, 7); x.fill(); }
  const t = texFrom(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); return mat(0xffffff, 0.95, 0, { map: t });
})();

/* ---------- ground: grass, site pad with roads, field ---------- */
{
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#6f8f48'; x.fillRect(0, 0, 256, 256);
  const r = rng(3); for (let i = 0; i < 5000; i++) { x.fillStyle = r() < 0.5 ? `rgba(40,70,25,${0.12 + r() * 0.2})` : `rgba(170,190,110,${0.1 + r() * 0.15})`; x.fillRect(r() * 256, r() * 256, 2 + r() * 3, 2 + r() * 3); }
  const t = texFrom(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 45);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(600, 450), mat(0xffffff, 0.95, 0, { map: t })); g.rotation.x = -Math.PI / 2; g.position.set(0, -0.03, -20); g.receiveShadow = true; scene.add(g);
}
const PX0 = -66, PX1 = 92, PZ0 = -44, PZ1 = 30;
{
  const ppm = 12, cw = (PX1 - PX0) * ppm, ch = (PZ1 - PZ0) * ppm; const c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d');
  const X = v => (v - PX0) * ppm, Z = v => (v - PZ0) * ppm;
  x.fillStyle = '#bdb6a6'; x.fillRect(0, 0, cw, ch);
  const r = rng(4); for (let i = 0; i < 40000; i++) { x.fillStyle = r() < 0.5 ? 'rgba(120,110,95,0.25)' : 'rgba(230,225,210,0.25)'; x.fillRect(r() * cw, r() * ch, 2, 2); }
  x.fillStyle = '#5d6165'; x.fillRect(0, Z(12), cw, 7 * ppm); x.fillRect(0, Z(-37), cw, 7 * ppm);
  x.strokeStyle = 'rgba(240,240,230,0.8)'; x.lineWidth = 3; x.setLineDash([36, 30]);
  for (const zc of [15.5, -33.5]) { x.beginPath(); x.moveTo(0, Z(zc)); x.lineTo(cw, Z(zc)); x.stroke(); }
  x.setLineDash([]); x.fillStyle = '#cfcac0';
  for (const [a, b, p, q] of [[-12, 12, -12, 12], [14, 30, -20, -4], [32, 52, 5, 11], [52, 72, -1, 8], [-58, -36, -12, 9], [-34, -9, -7, 3], [-40, -20, -32, -12], [-21, -12, -21, -9], [61, 73, -25, -11]])
    x.fillRect(X(a), Z(p), (b - a) * ppm, (q - p) * ppm);
  const t = texFrom(c); const g = new THREE.Mesh(new THREE.PlaneGeometry(PX1 - PX0, PZ1 - PZ0), mat(0xffffff, 0.95, 0, { map: t }));
  g.rotation.x = -Math.PI / 2; g.position.set((PX0 + PX1) / 2, 0, (PZ0 + PZ1) / 2); g.receiveShadow = true; scene.add(g);
}
// field (farm application area)
const FX0 = -118, FX1 = -70, FZ0 = -62, FZ1 = -8;
{
  const ppm = 8, cw = (FX1 - FX0) * ppm, ch = (FZ1 - FZ0) * ppm; const c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d');
  x.fillStyle = '#6a4a30'; x.fillRect(0, 0, cw, ch); for (let i = 0; i < ch; i += 12) { x.fillStyle = 'rgba(40,25,15,0.35)'; x.fillRect(0, i, cw, 4); }
  x.fillStyle = '#7f6648'; x.fillRect(0, (-33.5 - FZ0) * ppm - 14, cw, 28);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(FX1 - FX0, FZ1 - FZ0), mat(0xffffff, 0.95, 0, { map: texFrom(c) }));
  g.rotation.x = -Math.PI / 2; g.position.set((FX0 + FX1) / 2, 0.01, (FZ0 + FZ1) / 2); g.receiveShadow = true; scene.add(g);
  const geo = new THREE.IcosahedronGeometry(0.55, 0); const rr = rng(21); const list = [];
  for (let z = FZ0 + 1; z < FZ1 - 1; z += 1.5) { if (Math.abs(z + 33.5) < 2.2) continue; for (let xx = FX0 + 1; xx < FX1 - 1; xx += 1.6) list.push([xx + (rr() - .5) * 0.3, z, 0.8 + rr() * 0.5]); }
  const im = new THREE.InstancedMesh(geo, M.cropGreen, list.length); const d = new THREE.Object3D(); const col = new THREE.Color();
  list.forEach(([xx, z, s], i) => { d.position.set(xx, 0.35 * s, z); d.scale.set(s, s * 0.8, s); d.rotation.set(rr(), rr() * 3, rr()); d.updateMatrix(); im.setMatrixAt(i, d.matrix); im.setColorAt(i, col.setHSL(0.27 + rr() * 0.05, 0.45, 0.3 + rr() * 0.08)); });
  im.receiveShadow = true; scene.add(im);
}
for (const [x, z, s] of [[-70, 36, 1.3], [-40, 38, 1.1], [10, 40, 1.4], [50, 38, 1.2], [96, 20, 1.3], [98, -20, 1.2], [70, -52, 1.4], [20, -54, 1.2], [-30, -54, 1.3], [-62, -70, 1.1], [-125, -20, 1.2], [-122, -50, 1.0]]) {
  box(x - 0.3, x + 0.3, 0, 4 * s, z - 0.3, z + 0.3, M.wood);
  const c = new THREE.Mesh(new THREE.IcosahedronGeometry(3.2 * s, 1), mat(0x4c7a34, 0.85, 0, { flatShading: true })); c.position.set(x, 5.5 * s, z); c.castShadow = true; scene.add(c);
}

/* ---------- 1. reception bunker + delivery truck ---------- */
box(-56, -36, 0, 0.25, -12, 8, M.concrete);
box(-56, -36, 0, 6, -12, -11.3, M.concrete); box(-56, -55.3, 0, 5, -12, 7, M.concrete); box(-36.7, -36, 0, 5, -12, 7, M.concrete);
box(-55.3, -36.7, 0, 1.1, 6.4, 7, M.concrete);
for (const x of [-55.6, -36.4]) box(x - 0.2, x + 0.2, 5, 9.6, -11.8, -11.4, M.frame);
{ const r = new THREE.Mesh(new THREE.BoxGeometry(21, 0.3, 9), M.roof); r.position.set(-46, 9.8, -8.2); r.castShadow = true; scene.add(r); }
const wastePile = new THREE.Mesh(new THREE.SphereGeometry(7, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), M.waste);
wastePile.position.set(-46.5, 0.2, -3.2); wastePile.scale.set(1.15, 0.36, 1.0); wastePile.castShadow = true; wastePile.receiveShadow = true; scene.add(wastePile);
function makeTruck(cabCol, kind) {
  const g = new THREE.Group(); const cm = mat(cabCol, 0.45, 0.2);
  box(-1.25, 1.25, 0.6, 1.05, -4.6, 4.6, M.dark, { parent: g });
  box(-1.3, 1.3, 1.0, 3.5, 2.6, 4.6, cm, { parent: g });
  box(-1.15, 1.15, 2.4, 3.2, 4.59, 4.62, M.glass, { parent: g, cast: false });
  for (const z of [3.4, -1.6, -3.1]) for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.45, 18), M.black); w.rotation.z = Math.PI / 2; w.position.set(s * 1.1, 0.55, z); g.add(w); }
  let pivot = null;
  if (kind === 'tipper') {
    pivot = new THREE.Group(); pivot.position.set(0, 1.1, -4.5); g.add(pivot);
    const bm = mat(0x8a9298, 0.5, 0.4); box(-1.3, 1.3, 0, 0.15, 0, 6.8, bm, { parent: pivot });
    box(-1.3, -1.2, 0, 1.8, 0, 6.8, bm, { parent: pivot }); box(1.2, 1.3, 0, 1.8, 0, 6.8, bm, { parent: pivot }); box(-1.3, 1.3, 0, 2.0, 6.7, 6.8, bm, { parent: pivot });
    const load = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.4, 6.4), M.waste); load.position.set(0, 0.85, 3.4); pivot.add(load); pivot.userData.load = load;
  } else {
    const tk = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 6.6, 24), mat(0xb9bfc4, 0.35, 0.6)); tk.rotation.x = Math.PI / 2; tk.position.set(0, 2.25, -1.2); tk.castShadow = true; g.add(tk);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(g); return { g, pivot };
}
const tipper = makeTruck(0x2f7d46, 'tipper');
const tanker = makeTruck(0x2f6f9f, 'tanker');

/* ---------- 2. pretreatment: conveyor, shredder, mixing tank, feed pump ---------- */
const CONV_A = V(-41, 1.3, -2), CONV_B = V(-29.6, 9.3, -2);
{
  const d = CONV_B.clone().sub(CONV_A), L = d.length(), ang = Math.atan2(d.y, -d.x);
  const g = new THREE.Group(); g.position.copy(CONV_A).add(CONV_B).multiplyScalar(0.5); g.rotation.z = Math.atan2(d.y, d.x); scene.add(g);
  box(-L / 2, L / 2, -0.15, 0.05, -0.65, 0.65, M.black, { parent: g });
  box(-L / 2, L / 2, -0.15, 0.45, -0.8, -0.65, M.yellowSteel, { parent: g }); box(-L / 2, L / 2, -0.15, 0.45, 0.65, 0.8, M.yellowSteel, { parent: g });
  for (let i = 0; i <= 4; i++) { const x = -L / 2 + i * L / 4; const leg = cylBetween(V(0, 0, 0), V(0, 1, 0), 0.1, M.frame); scene.add(leg); const p = CONV_A.clone().lerp(CONV_B, i / 4); leg.scale.y = p.y - 0.2; leg.position.set(p.x, (p.y - 0.2) / 2, -2); }
}
box(-30, -26, 5.3, 5.5, -4, 0, M.frame);
for (const [x, z] of [[-29.8, -3.8], [-26.2, -3.8], [-29.8, -0.2], [-26.2, -0.2]]) box(x - 0.12, x + 0.12, 0, 5.3, z - 0.12, z + 0.12, M.frame);
box(-29.4, -26.6, 5.5, 7.6, -3.4, -0.6, mat(0x4f6f7f, 0.5, 0.4));
{ const h = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 1.5, 1.7, 4, 1, true), mat(0x6a8796, 0.5, 0.4, { side: THREE.DoubleSide })); h.rotation.y = Math.PI / 4; h.position.set(-28, 8.45, -2); h.castShadow = true; scene.add(h); }
box(-26.6, -25.6, 6.0, 7.0, -2.6, -1.4, M.dark);
pipeRun([V(-28, 5.4, -2), V(-21.6, 4.75, -2)], 0.45, mat(0x8a9298, 0.5, 0.4));
const MIX_X = -19.5, MIX_Z = -2, MIX_R = 3.2;
{
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(MIX_R, MIX_R, 4.5, 40, 1, true), mat(0x9fb0a6, 0.55, 0.35, { side: THREE.DoubleSide }));
  shell.position.set(MIX_X, 2.25, MIX_Z); shell.castShadow = true; shell.receiveShadow = true; scene.add(shell);
  const surf = new THREE.Mesh(new THREE.CircleGeometry(MIX_R - 0.05, 40), M.slurry); surf.rotation.x = -Math.PI / 2; surf.position.set(MIX_X, 3.9, MIX_Z); scene.add(surf);
  box(MIX_X - 3.4, MIX_X + 3.4, 4.5, 4.75, MIX_Z - 0.4, MIX_Z + 0.4, M.frame);
  vcyl(MIX_X, MIX_Z, 0.45, 4.75, 5.9, mat(0x3f74a8, 0.45, 0.4));
}
const mixAgit = new THREE.Group(); mixAgit.position.set(MIX_X, 0, MIX_Z); scene.add(mixAgit);
{ const s = cylBetween(V(0, 1, 0), V(0, 4.8, 0), 0.08, M.steel); mixAgit.add(s); for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.35), M.steel); b.position.y = 1.3; b.rotation.y = i * 2.094; b.geometry.translate(1.1, 0, 0); mixAgit.add(b); } }
function pumpSkid(x, z, rotY = 0, col = 0x3f74a8) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g);
  box(-1.2, 1.2, 0, 0.25, -0.6, 0.6, M.frame, { parent: g });
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 20), mat(col, 0.45, 0.4)); p.rotation.z = Math.PI / 2; p.position.set(-0.6, 0.75, 0); g.add(p);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 1.1, 20), mat(0x4a5560, 0.5, 0.5)); m.rotation.z = Math.PI / 2; m.position.set(0.4, 0.7, 0); g.add(m);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}
pumpSkid(-13, -1.5);

/* ---------- 3. anaerobic digester with gas-tight dome (cutaway) ---------- */
const DR = 9, DRI = 8.7, DH = 8.5, DSC = -3.5, DRS = 15, DRSI = 14.7, LEV = 7.0;
const cut = { v: 0 };
box(-10, 10, 0, 0.3, -10, 10, M.concrete);
const frontMats = [];
function shellPart(front) {
  const thS = front ? -Math.PI / 2 : Math.PI / 2, phS = front ? 0 : Math.PI;
  const wm = mat(0xffffff, 0.6, 0.3, { map: claddingTex.clone(), side: THREE.DoubleSide }); wm.map.needsUpdate = true; wm.map.repeat.set(30, 1);
  const dm = mat(0x4d5a52, 0.6, 0.2, { side: THREE.DoubleSide });
  if (front) { for (const m of [wm, dm]) { m.transparent = true; frontMats.push(m); } }
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(DR, DR, DH - 0.3, 64, 1, true, thS, Math.PI), wm); wall.position.y = 0.3 + (DH - 0.3) / 2;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(DRS, 64, 12, phS, Math.PI, 0, Math.asin(DR / DRS)), dm); dome.position.y = DSC;
  for (const o of [wall, dome]) { o.castShadow = true; o.receiveShadow = true; scene.add(o); }
  for (let i = 0; i < 4; i++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(DR + 0.04, 0.06, 6, 64, Math.PI), wm); ring.rotation.x = -Math.PI / 2; if (front) ring.rotation.z = Math.PI; ring.position.y = 1.5 + i * 2; scene.add(ring); }
}
shellPart(false); shellPart(true);
{ // inner surfaces (back half)
  const w = new THREE.Mesh(new THREE.CylinderGeometry(DRI, DRI, DH - 0.3, 64, 1, true, Math.PI / 2, Math.PI), M.concreteIn); w.position.y = 0.3 + (DH - 0.3) / 2; scene.add(w);
  const d = new THREE.Mesh(new THREE.SphereGeometry(DRSI, 64, 12, Math.PI, Math.PI, 0, Math.asin(DRI / DRSI)), mat(0x8e958e, 0.8, 0, { side: THREE.DoubleSide })); d.position.y = DSC; scene.add(d);
}
const rIn = y => y <= DSC + Math.sqrt(DRSI * DRSI - DRI * DRI) ? DRI : Math.sqrt(Math.max(0, DRSI * DRSI - (y - DSC) ** 2));
const rOut = y => y <= DH ? DR : Math.sqrt(Math.max(0, DRS * DRS - (y - DSC) ** 2));
const topI = DSC + DRSI, topO = DSC + DRS;
const cutGroup = new THREE.Group(); scene.add(cutGroup);
const rimMat = mat(0xb4aea3, 0.9, 0, { transparent: true, side: THREE.DoubleSide });
{
  const ys = n => Array.from({ length: n + 1 }, (_, i) => i / n);
  for (const s of [1, -1]) {
    const pts = [V(0, 0, 0), V(s * DR, 0, 0)];
    ys(40).forEach(f => { const y = lerp(0, topO, f); pts.push(V(s * rOut(y), y, 0)); });
    ys(40).reverse().forEach(f => { const y = lerp(0.3, topI, f); pts.push(V(s * rIn(y), y, 0)); });
    pts.push(V(0, 0.3, 0));
    const shp = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, p.y))); const m = new THREE.Mesh(new THREE.ShapeGeometry(shp), rimMat); m.position.z = 0.02; cutGroup.add(m);
  }
  const sl = new THREE.Mesh(new THREE.PlaneGeometry(2 * DRI, LEV - 0.3), M.slurry); sl.position.set(0, 0.3 + (LEV - 0.3) / 2, 0.03); cutGroup.add(sl);
  const vol = new THREE.Mesh(new THREE.CylinderGeometry(DRI - 0.02, DRI - 0.02, LEV - 0.3, 48, 1, false, Math.PI / 2, Math.PI), M.slurry); vol.position.y = 0.3 + (LEV - 0.3) / 2; cutGroup.add(vol);
  const gp = []; ys(30).forEach(f => { const y = lerp(LEV, topI, f); gp.push(new THREE.Vector2(rIn(y), y)); }); ys(30).reverse().forEach(f => { const y = lerp(LEV, topI, f); gp.push(new THREE.Vector2(-rIn(y), y)); });
  const gf = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(gp)), M.gasFace); gf.position.z = 0.04; cutGroup.add(gf);
  for (const y of [1.2, 2.0]) { const hp = new THREE.Mesh(new THREE.TorusGeometry(DRI - 0.25, 0.12, 8, 56, Math.PI), mat(0xb86b3a, 0.4, 0.6, { emissive: 0x000000 })); hp.rotation.x = -Math.PI / 2; hp.position.y = y; cutGroup.add(hp); hp.userData.heat = true; }
}
const mixers = [];
for (const [x0, y, z, dir] of [[-8.6, 2.6, -2.5, 1], [8.6, 4.2, -3.5, -1]]) {
  const g = new THREE.Group(); scene.add(g);
  g.add(cylBetween(V(x0, y, z), V(x0 + dir * 4.0, y, z), 0.1, M.steel));
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.9, 16), mat(0x3f74a8, 0.45, 0.4)); motor.rotation.z = Math.PI / 2; motor.position.set(x0 + dir * 0.6, y, z); g.add(motor);
  const prop = new THREE.Group(); prop.position.set(x0 + dir * 4.1, y, z); g.add(prop);
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 0.38), M.steel); b.geometry.translate(0, 0.65, 0); b.rotation.x = i * 2.094; prop.add(b); }
  cutGroup.add(g); mixers.push(prop);
}
// gas outlet + relief on dome
pipeRun([V(1.5, 10.9, -1.5), V(1.5, 12.6, -1.5)], 0.25); vcyl(-2.5, -2.5, 0.22, 10.8, 12.0, M.steel, 16); vcyl(-2.5, -2.5, 0.35, 12.0, 12.4, M.red, 16);
// feed pipe from mixing tank via pump to digester
const P = {
  feed: [V(MIX_X + MIX_R, 0.75, -1.5), V(-13.6, 0.75, -1.5), V(-12.4, 0.75, -1.5), V(-11.8, 0.75, -1.5), V(-11.8, 4.0, -1.5), V(-8.95, 4.0, -1.5)],
  gas1: [V(1.5, 12.6, -1.5), V(10.5, 12.6, -1.5), V(10.5, 1.2, -1.5), V(10.5, 1.2, -12), V(15.6, 1.2, -12)],
  gas2: [V(28.4, 1.2, -12), V(32, 1.2, -12), V(32, 1.2, 8), V(38.0, 1.2, 8)],
  gas3: [V(40.0, 1.2, 8), V(52, 1.2, 8), V(52, 1.2, 4), V(53.2, 1.2, 4)],
  upg: [V(36.5, 1.2, 8), V(36.5, 1.2, -1), V(38.2, 1.2, -1)],
  heatSup: [V(59.4, 2.0, -3.4), V(59.4, 2.0, -22), V(3, 2.0, -22), V(3, 2.0, -8.5)],
  heatRet: [V(2.2, 1.3, -8.7), V(2.2, 1.3, -22.8), V(60.6, 1.3, -22.8), V(60.6, 1.3, -3.4)],
  heatBld: [V(60.6, 2.7, -3.0), V(67, 2.7, -3.0), V(67, 2.7, -12)],
  cool: [V(59.6, 1.6, 2.0), V(59.6, 1.6, -2.6)],
  elecA: [V(64.5, 1.2, 4), V(67.6, 1.2, 4)],
  elecB: [V(70.2, 3.6, 4), V(77, 9.0, 4), V(87, 9.0, 4), V(104, 9.0, 4)],
  dig1: [V(-6.4, 0.8, -6.4), V(-9.6, 0.8, -9.6)],
  dig2: [V(-10.8, 0.8, -10.8), V(-14, 0.8, -14), V(-14, 0.8, -16), V(-14, 4.6, -16), V(-14.6, 4.6, -16)],
  liq: [V(-16, 3.6, -16), V(-16, 1.0, -16), V(-16, 1.0, -22), V(-23.2, 1.0, -22)],
};
pipeRun(P.feed, 0.22); pipeRun(P.gas1, 0.25); pipeRun(P.gas2, 0.25); pipeRun(P.gas3, 0.25); pipeRun([V(38, 1.2, 8), V(40, 1.2, 8)], 0.25);
pipeRun(P.upg, 0.2, M.ghost);
pipeRun(P.heatSup, 0.16, mat(0xb06a3a, 0.4, 0.5)); pipeRun(P.heatRet, 0.16, mat(0x5b86a8, 0.4, 0.4)); pipeRun(P.heatBld, 0.13, mat(0xb06a3a, 0.4, 0.5)); pipeRun(P.cool, 0.13, mat(0xb06a3a, 0.4, 0.5));
pipeRun(P.dig1, 0.2); pipeRun(P.dig2, 0.2); pipeRun(P.liq, 0.2); pipeRun(P.elecA, 0.07, M.black);
for (let i = 0; i < 3; i++) pipeRun(P.elecB.map(p => V(p.x, p.y + (p.y > 5 ? i * 0.5 : 0), p.z + (i - 1) * 0.5)), 0.03, M.black);
for (const x of [77, 87]) { box(x - 0.25, x + 0.25, 0, 10.2, 3.75, 4.25, M.wood); box(x - 0.1, x + 0.1, 8.9, 9.1, 2.8, 5.2, M.wood); }
for (const x of [6, 12, 18, 24, 30, 36, 42, 48, 54]) box(x - 0.2, x + 0.2, 0, 1.15, -23.2, -21.6, M.frame);
pumpSkid(-10.2, -10.2, Math.PI / 4, 0x8a5a2b);

/* ---------- 4. gas holder (double membrane) ---------- */
const GH = { x: 22, z: -12, r: 6.5 };
vcyl(GH.x, GH.z, GH.r + 0.2, 0, 0.9, M.concrete, 48);
const ghOuterMat = mat(0x9fb3a5, 0.6, 0.05, { transparent: true, side: THREE.DoubleSide });
const ghOuter = new THREE.Mesh(new THREE.SphereGeometry(GH.r, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), ghOuterMat);
ghOuter.scale.y = 0.85; ghOuter.position.set(GH.x, 0.9, GH.z); ghOuter.castShadow = true; scene.add(ghOuter);
const ghInner = new THREE.Mesh(new THREE.SphereGeometry(GH.r - 0.25, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe2c25a, 0.5, 0, { side: THREE.DoubleSide }));
ghInner.position.set(GH.x, 0.9, GH.z); scene.add(ghInner);
vcyl(GH.x + 4.2, GH.z + 2.5, 0.2, 0.9, 6.0, M.steel, 12); vcyl(GH.x + 4.2, GH.z + 2.5, 0.32, 6.0, 6.5, M.red, 12);

/* ---------- 5. gas treatment train ---------- */
vcyl(35, 8, 0.55, 0.2, 2.6, M.vessel); pipeRun([V(35, 0.2, 8), V(35, 0.05, 9.2)], 0.06, M.steel);
vcyl(39, 8, 1.3, 0, 5.6, mat(0x557587, 0.45, 0.4)); vcyl(39, 8, 1.4, 5.6, 5.9, M.steel);
{ const f = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.6, 20), mat(0x6f8796, 0.45, 0.4)); f.rotation.z = Math.PI / 2; f.position.set(43, 1.2, 8); f.castShadow = true; scene.add(f); }
box(45.3, 46.5, 0.2, 2.0, 7.3, 8.7, mat(0x3f74a8, 0.45, 0.4)); { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 18), mat(0x4a5560, 0.5, 0.5)); m.rotation.x = Math.PI / 2; m.position.set(45.9, 1.0, 9.3); scene.add(m); }
box(48.6, 49.6, 0.7, 1.7, 7.6, 8.4, mat(0x6d8291, 0.5, 0.3));
const meterNeedle = (() => { const f = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), M.white); f.position.set(49.1, 1.25, 8.41); scene.add(f); const n = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.01), M.red); n.geometry.translate(0, 0.12, 0); n.position.set(49.1, 1.25, 8.43); scene.add(n); return n; })();
for (const x of [34, 37.5, 42, 47.5, 51]) box(x - 0.15, x + 0.15, 0, 1.0, 7.8, 8.2, M.frame);
// optional upgrading skid (not in PFD): ghosted
box(38.2, 45, 0.2, 3.2, -2.6, 0.6, M.ghost, { cast: false });
for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 6.2, 12), M.ghost); c.rotation.z = Math.PI / 2; c.position.set(41.6, 0.9 + (i % 3) * 0.8, -1.8 + Math.floor(i / 3) * 1.4); scene.add(c); }

/* ---------- 6. CHP container, heat recovery, transformer ---------- */
box(53, 65, 0, 0.2, 1.6, 6.4, M.concrete);
{
  const cm = mat(0x3a9b48, 0.45, 0.25);
  box(53.2, 64.8, 0.2, 3.4, 1.8, 2.05, cm); box(53.2, 64.8, 3.15, 3.4, 1.8, 6.2, cm); box(53.2, 53.45, 0.2, 3.4, 1.8, 6.2, cm); box(64.55, 64.8, 0.2, 3.4, 1.8, 6.2, cm);
  box(53.2, 55.4, 0.2, 3.4, 5.95, 6.2, cm); box(62.6, 64.8, 0.2, 3.4, 5.95, 6.2, cm);
  box(55.8, 59.6, 0.4, 2.2, 2.8, 4.6, M.dark); box(56.0, 59.4, 2.2, 2.6, 3.0, 4.4, mat(0x50565c, 0.5, 0.4));
  const gen = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.0, 28), mat(0x7f8a91, 0.4, 0.6)); gen.rotation.z = Math.PI / 2; gen.position.set(60.8, 1.3, 3.7); gen.castShadow = true; scene.add(gen);
  box(62.4, 63.4, 0.4, 2.6, 2.4, 3.2, M.dark);
  box(55, 62, 3.4, 4.6, 2.3, 5.7, mat(0x4a5258, 0.5, 0.4));
  vcyl(63.6, 3.2, 0.35, 3.4, 9.5, M.steel, 16);
}
const engineParts = [];
for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.35, 12), M.steel); p.position.set(56.3 + i * 0.55, 2.75, 3.7); scene.add(p); engineParts.push(p); }
const exhaust = []; const smokeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(235,235,235,0.6)'); g.addColorStop(1, 'rgba(235,235,235,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return texFrom(c); })();
for (let i = 0; i < 8; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 })); scene.add(s); exhaust.push(s); }
box(59.0, 61.6, 0, 2.4, -3.8, -2.6, mat(0x8a96a0, 0.4, 0.6));
for (let i = 0; i < 9; i++) box(59.1 + i * 0.28, 59.18 + i * 0.28, 0.2, 2.3, -3.85, -2.55, M.steel, { cast: false });
box(67.6, 70.4, 0, 3.6, 2.6, 5.4, mat(0x7c8791, 0.5, 0.5)); for (let i = 0; i < 6; i++) box(67.4, 67.6, 0.3, 3.2, 2.8 + i * 0.45, 2.95 + i * 0.45, M.frame);
for (const z of [3.2, 4.0, 4.8]) vcyl(69, z, 0.12, 3.6, 4.4, M.white, 10);
box(62, 72, 0, 6, -24, -12, M.plaster); box(63, 71, 2.5, 4.5, -12.05, -11.95, M.glass, { cast: false }); box(61.6, 72.4, 6, 6.4, -24.4, -11.6, M.roof);

/* ---------- 7. digestate: pump, separator, storage, solids ---------- */
for (const [x, z] of [[-18.6, -17.2], [-14.4, -17.2], [-18.6, -14.8], [-14.4, -14.8]]) box(x - 0.12, x + 0.12, 0, 3.6, z - 0.12, z + 0.12, M.frame);
box(-19, -14, 3.4, 3.6, -17.5, -14.5, M.frame);
{ const s = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 3.2, 24), mat(0x6f8796, 0.45, 0.4)); s.rotation.z = Math.PI / 2; s.position.set(-16.2, 4.4, -16); s.castShadow = true; scene.add(s); }
vcyl(-14.3, -16, 0.35, 4.0, 4.9, mat(0x4a5560, 0.5, 0.5));
pipeRun([V(-17.8, 4.0, -16), V(-19.6, 2.4, -16)], 0.35, mat(0x8a9298, 0.5, 0.4));
const solidsPile = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.solids); solidsPile.position.set(-20.6, 0, -16); solidsPile.scale.y = 0.55; solidsPile.castShadow = true; scene.add(solidsPile);
const ST = { x: -30, z: -22, r: 7 };
vcyl(ST.x, ST.z, ST.r, 0, 5, M.tank, 48);
{ const c = new THREE.Mesh(new THREE.ConeGeometry(ST.r + 0.2, 1.6, 48), mat(0x4d5a52, 0.6, 0.2)); c.position.set(ST.x, 5.8, ST.z); c.castShadow = true; scene.add(c); }
pipeRun([V(ST.x - ST.r, 1.0, ST.z), V(-40, 1.0, -22), V(-40, 1.0, -29)], 0.18);


/* ---------- valves (open time in seconds; Infinity = stays closed) ---------- */
valve(V(10.5, 7, -1.5), V(0, 1, 0), V(0, 0, 1), { scale: 5, open: 43.8 });
valve(V(31.9, 1.2, -4), V(0, 0, 1), V(0, 1, 0), { scale: 5, open: 51.5 });
valve(V(51, 1.2, 8), V(1, 0, 0), V(0, 1, 0), { scale: 5, open: 61.6 });
valve(V(36.5, 1.2, 4.5), V(0, 0, -1), V(0, 1, 0), { scale: 5, open: Infinity });

/* ---------- flow indicators: sleeve(path, radius, kind, on-time) ---------- */
sleeve(P.feed, 0.3, 'dig', 24.0);
sleeve(P.gas1, 0.34, 'gas', 44.0);
sleeve(P.gas2, 0.34, 'dirty', 51.7);
sleeve([V(38, 1.2, 8), V(40, 1.2, 8)], 0.34, 'dirty', 51.9);
sleeve(P.gas3, 0.34, 'clean', 53.2);
sleeve(P.elecA, 0.12, 'elec', 62.6);
for (let i = 0; i < 3; i++) sleeve(P.elecB.map(p => V(p.x, p.y + (p.y > 5 ? i * 0.5 : 0), p.z + (i - 1) * 0.5)), 0.07, 'elec', 62.9);
sleeve(P.cool, 0.2, 'hot', 66.2);
sleeve(P.heatSup, 0.22, 'hot', 66.6); sleeve(P.heatBld, 0.19, 'hot', 67.0); sleeve(P.heatRet, 0.22, 'water', 67.4);
sleeve(P.dig1, 0.28, 'dig', 71.6); sleeve(P.dig2, 0.28, 'dig', 72.0); sleeve(P.liq, 0.28, 'dig', 73.0);


/* ---------- particles ---------- */
const sph = new THREE.IcosahedronGeometry(1, 1), cube = new THREE.BoxGeometry(1, 1, 1);
const pm = new THREE.MeshStandardMaterial({ roughness: 0.7 }), gm = new THREE.MeshBasicMaterial({ toneMapped: false });
const DUMP = particles(70, cube, pm), CONV = particles(46, cube, pm), CHUTE = particles(30, sph, pm), SWIRL = particles(40, sph, pm);
const MIX = particles(130, sph, pm), BUB = particles(55, sph, gm), FEEDIN = particles(30, sph, pm);
const MIC = particles(80, new THREE.CapsuleGeometry(0.06, 0.14, 3, 6), new THREE.MeshStandardMaterial({ color: 0x8fb35a, roughness: 0.5, emissive: 0x2c4a10 }));
const DRIP = particles(10, sph, gm), SOL = particles(24, sph, pm), SPRAY = particles(90, sph, pm);
const tmpV = new THREE.Vector3();
const WASTE_COLS = [0x5f8a33, 0x8aa63c, 0xa8792f, 0x4d3520, 0xc9a45a, 0x7d4b2a];
initCols(DUMP, i => WASTE_COLS[i % 6]); initCols(CONV, i => WASTE_COLS[(i * 7) % 6]); initCols(CHUTE, i => [0x6e4b2b, 0x8a6a44, 0x5f8a33][i % 3]);
initCols(SWIRL, i => [0x8a6a44, 0x9c8a4e, 0x4a3019][i % 3]); initCols(MIX, i => [0x9c8a4e, 0x3a2614, 0x8a6a44, 0xb39a60][i % 4]);
initCols(BUB, () => 0xffd24a); initCols(FEEDIN, i => [0x5b3c22, 0x7a5734][i % 2]); initCols(DRIP, () => 0x7fb6e6);
initCols(SOL, i => [0x4a3420, 0x5e4329][i % 2]); initCols(SPRAY, i => [0x5e4329, 0x4a3420, 0x6e4b2b][i % 3]);
const R = (() => { const r = rng(99); return Array.from({ length: 600 }, () => r()); })();
const convPath = makePath([CONV_A.clone().add(V(0, 0.35, 0)), CONV_B.clone().add(V(0, 0.35, 0)), V(-28, 8.6, -2)]);
const chutePath = makePath([V(-28, 5.9, -2), V(-21.2, 5.1, -2), V(-20.6, 3.95, -2)]);
const feedInPath = makePath([V(-8.6, 4.0, 0.08), V(-6.5, 3.6, 0.08), V(-4.5, 3.2, 0.08)]);

/* ---------- state ---------- */
function truckState(t) {
  const back = sstep(5.2, 8.4, t);
  const tilt = sstep(8.6, 10.2, t) * (1 - sstep(12.8, 14.4, t));
  const leave = sstep(14.6, 18, t);
  return { z: lerp(26, 11.6, back) + leave * 20, tilt };
}
function updateWorld(t) {
  // truck
  const ts = truckState(t); tipper.g.position.set(-46, 0, ts.z); tipper.pivot.rotation.x = -ts.tilt * 0.75;
  tipper.pivot.userData.load.visible = t < 11.2; tipper.pivot.userData.load.scale.y = 1 - sstep(9.6, 11.2, t) * 0.8;
  wastePile.scale.y = 0.36 + 0.08 * sstep(9.8, 12.6, t);
  // dumping
  for (let k = 0; k < DUMP.count; k++) {
    const T = 1.1, s = frac(t / T + k / DUMP.count), te = t - s * T, vis = te > 9.4 && te < 12.4;
    const x = -46 + (R[k] - 0.5) * 2.2, z0 = 6.8, z1 = 2 - R[k + 1] * 4, y0 = 2.6 + R[k + 2], y = lerp(y0, 1.2, s * s) + Math.sin(Math.PI * s) * 0.5;
    setP(DUMP, k, x, y, lerp(z0, z1, s), vis ? 0.22 + R[k + 3] * 0.2 : 0, vis ? 0.12 : 0, R[k + 4] * 6, R[k + 5] * 6);
  }
  DUMP.instanceMatrix.needsUpdate = true;
  // conveyor + shredder chute + mixing
  const run = sstep(11.0, 12.0, t);
  for (let k = 0; k < CONV.count; k++) { const s = frac(t * 0.12 + k / CONV.count); const p = convPath.at(s * convPath.total, tmpV); setP(CONV, k, p.x, p.y, p.z + (R[k] - 0.5) * 0.7, run * (0.22 + R[k + 9] * 0.15), run * 0.15, R[k + 3] * 6); }
  CONV.instanceMatrix.needsUpdate = true;
  for (let k = 0; k < CHUTE.count; k++) { const s = frac(t * 0.4 + k / CHUTE.count); const p = chutePath.at(s * chutePath.total, tmpV); setP(CHUTE, k, p.x, p.y + 0.15, p.z + (R[k + 30] - 0.5) * 0.5, run * 0.12); }
  CHUTE.instanceMatrix.needsUpdate = true;
  mixAgit.rotation.y = t * 1.4;
  for (let k = 0; k < SWIRL.count; k++) { const a = R[k + 50] * 6.28 + t * (0.5 + 0.4 * R[k + 51]), r = 0.4 + R[k + 52] * 2.5; setP(SWIRL, k, MIX_X + Math.cos(a) * r, 3.95, MIX_Z + Math.sin(a) * r, 0.13, 0.05); }
  SWIRL.instanceMatrix.needsUpdate = true;
  // digester cutaway
  cut.v = win(t, 24.4, 43.4, 1.2) + win(t, 78.2, 83.5, 0.8);
  frontMats.forEach(m => { m.opacity = 1 - cut.v; m.depthWrite = cut.v < 0.02; m.visible = m.opacity > 0.01; });
  rimMat.opacity = cut.v; cutGroup.visible = cut.v > 0.01;
  M.gasFace.opacity = 0.32 * cut.v;
  mixers.forEach((p, i) => p.rotation.x = t * (i ? -5 : 5));
  const heatOn = sstep(66.6, 67.4, t);
  cutGroup.traverse(o => { if (o.userData.heat) o.material.emissive.setRGB(0.5 * heatOn, 0.18 * heatOn, 0); });
  const cv = cut.v, ctr = 3.7;
  for (let k = 0; k < MIX.count; k++) {
    const a = 0.2 + 0.8 * R[k], ang = R[k + 170] * 6.28 + t * (0.06 + 0.08 * R[k + 340]) * (k % 5 === 0 ? -1 : 1);
    const x = 7.6 * a * Math.cos(ang), y = ctr + 2.9 * a * Math.sin(ang); const s = (k % 4 === 0 ? 0.18 : 0.11) * (0.7 + 0.6 * R[k + 40]) * cv;
    setP(MIX, k, x, y, 0.08, s, k % 4 === 0 ? s * 0.35 : s, ang);
  }
  MIX.instanceMatrix.needsUpdate = true;
  for (let k = 0; k < MIC.count; k++) {
    const v = cv * sstep(26, 27.5, t) * (1 - sstep(42.3, 43, t)) * 1.3;
    setP(MIC, k, (R[k + 60] * 2 - 1) * 7.6 + 0.2 * Math.sin(t + k), 0.8 + R[k + 61] * 5.6 + 0.15 * Math.cos(t * 1.2 + k), 0.1, v, v, t * 0.8 + k);
  }
  MIC.instanceMatrix.needsUpdate = true;
  for (let k = 0; k < BUB.count; k++) {
    const y0 = 0.6 + R[k + 80] * 3.5, x0 = (R[k + 81] * 2 - 1) * 7.8, v = 0.7 + 0.8 * R[k + 82], L = LEV - y0, y = y0 + frac(t * v / L + R[k + 83]) * L;
    setP(BUB, k, x0 + 0.2 * Math.sin(t * 3 + k), y, 0.1, cv * (0.07 + 0.06 * R[k + 84]));
  }
  BUB.instanceMatrix.needsUpdate = true;
  for (let k = 0; k < FEEDIN.count; k++) { const s = frac(t * 0.3 + k / FEEDIN.count); const p = feedInPath.at(s * feedInPath.total, tmpV); setP(FEEDIN, k, p.x, p.y + (R[k + 99] - 0.5) * 0.4, p.z, cv * 0.16); }
  FEEDIN.instanceMatrix.needsUpdate = true;
  // gas holder
  const gInv = 0.5 + 0.4 * sstep(44.2, 49.5, t);
  ghInner.scale.y = gInv * 0.85; ghOuterMat.opacity = 1 - 0.68 * win(t, 43.6, 51, 0.8); ghOuterMat.depthWrite = ghOuterMat.opacity > 0.99;
  // condensate drips
  for (let k = 0; k < DRIP.count; k++) { const s = frac(t * 0.8 + k / DRIP.count); setP(DRIP, k, 35, lerp(0.15, 0.02, s), lerp(8.2, 9.2, s), sstep(52, 53, t) * 0.08); }
  DRIP.instanceMatrix.needsUpdate = true;
  meterNeedle.rotation.z = -Math.max(0, t - 53.2) * 1.2;
  // CHP
  const chp = sstep(61.8, 62.4, t);
  engineParts.forEach((p, i) => p.position.y = 2.75 + chp * 0.06 * Math.sin(t * 40 + i * 2.1));
  exhaust.forEach((s, i) => { const p = frac(t * 0.3 + i / exhaust.length); s.position.set(63.6 + p * 2.5, 9.6 + p * 5, 3.2 - p * 1); s.scale.setScalar(0.8 + p * 3); s.material.opacity = chp * 0.35 * Math.sin(Math.PI * p); });
  // digestate: separator solids, tanker
  for (let k = 0; k < SOL.count; k++) { const s = frac(t * 0.7 + k / SOL.count); setP(SOL, k, lerp(-19.4, -20.4, s) + (R[k + 200] - 0.5) * 0.4, lerp(2.3, 0.9, s * s), -16 + (R[k + 201] - 0.5) * 0.6, sstep(72.6, 73.2, t) * 0.14); }
  SOL.instanceMatrix.needsUpdate = true;
  const drive = sstep(73.4, 77.8, t);
  tanker.g.position.set(lerp(-40, -96, drive), 0, -33.5); tanker.g.rotation.y = -Math.PI / 2;
  for (let k = 0; k < SPRAY.count; k++) {
    const s = frac(t * 1.2 + k / SPRAY.count), te = t - s / 1.2, on = te > 75.6 && te < 83;
    const bx = lerp(-40, -96, sstep(73.4, 77.8, te)) + 4.2; const sp = (R[k + 300] - 0.5) * 2;
    setP(SPRAY, k, bx + s * 1.5, 1.6 - s * s * 1.5, -33.5 + sp * s * 6, on ? 0.12 : 0);
  }
  SPRAY.instanceMatrix.needsUpdate = true;
}


/* ---------- timeline ---------- */
const SCENES = [
  { t0: 0, t1: 5, name: 'Overview', keys: [[[66, 66, 112], [23, 0, -8]], [[44, 64, 118], [21, 0, -8]]] },
  { t0: 5, t1: 15, name: 'Feedstock reception', keys: [[[-22, 15, 40], [-44, 2.5, 4]], [[-28, 12, 34], [-46, 2, 1]]] },
  { t0: 15, t1: 25, name: 'Pretreatment', keys: [[[-38, 13, 26], [-31, 4.5, -2]], [[-26, 11, 25], [-24, 4, -2]], [[-12, 10, 24], [-16, 3.5, -2]]] },
  { t0: 25, t1: 43, name: 'Anaerobic digestion', keys: [[[6.4, 6.5, 28], [5.6, 4.6, -1]], [[6.0, 5.5, 24.5], [5.4, 4.4, -1]]] },
  { t0: 43, t1: 51, name: 'Biogas collection and storage', keys: [[[4, 20, 26], [8, 7, -5]], [[14, 14, 18], [20, 4, -11]]] },
  { t0: 51, t1: 61, name: 'Gas cleaning', keys: [[[31, 11, 29], [38, 2.2, 5]], [[39, 11, 29], [42, 2.2, 4]], [[45, 10.5, 28], [45, 2.2, 4]]] },
  { t0: 61, t1: 71, name: 'Energy conversion', keys: [[[54, 7, 18], [59, 2.0, 4]], [[64, 9, 18], [65, 3.0, 2]], [[80, 16, 10], [64, 2.5, -10]]] },
  { t0: 71, t1: 78, name: 'Digestate recovery', keys: [[[-2, 13, -38], [-15, 2, -15]], [[-22, 20, -50], [-32, 2, -24]], [[-58, 26, -60], [-82, 0, -33]]] },
  { t0: 78, t1: 83, name: 'The complete plant', keys: [[[-24, 86, 112], [18, 0, -10]], [[10, 88, 118], [18, 0, -10]]] },
];

const LABELS = [
  [0.7, 4.7, 'Waste reception', [-46, 5, -6], 30, 110, C.feed, 1],
  [1.0, 4.7, 'Digester', [0, 11.5, 0], -60, -110, C.slurry, 0],
  [1.3, 4.7, 'Gas holder', [22, 6.4, -12], 20, -110, C.gas, 0],
  [1.6, 4.7, 'Combined heat and power', [59, 3.4, 4], 40, -100, C.heat, 0],
  [1.9, 4.7, 'Digestate storage', [-30, 6.6, -22], -40, -80, C.slurry, 0],
  [5.6, 14.7, 'Delivery truck', [-46, 3.6, 16], 70, -40, C.equip, 1],
  [7.0, 14.7, 'Food waste, vegetable residues, manure', [-47, 2.2, -2], -60, -150, C.feed, 0],
  [8.0, 14.7, 'Reception bunker', [-54, 5.2, 2], -50, 70, C.equip, 1],
  [15.6, 24.7, 'Conveyor', [-35, 5.6, -2], 60, -110, C.equip, 1],
  [16.4, 24.7, 'Shredder', [-28, 8.8, -2], 40, -100, C.equip, 1],
  [17.8, 24.7, 'Mixing tank', [MIX_X, 5.6, MIX_Z], 70, -80, C.slurry, 1],
  [20.4, 24.7, 'Feed pump', [-13, 1.1, -1.5], 60, 70, C.equip, 1],
  [25.8, 42.7, 'Gas-tight dome', [-3, 10.6, 0.1], -80, -60, C.gas, 0],
  [26.4, 42.7, 'Biogas', [-4.5, 8.0, 0.1], -120, 10, C.gas, 0],
  [27.0, 42.7, 'Slurry inlet', [-8.6, 4.0, 0.1], 70, -60, C.slurry, 0],
  [27.6, 42.7, 'Mixer', [-4.4, 2.6, -2.5], 40, 120, C.equip, 1],
  [28.2, 42.7, 'Heating pipes', [6.5, 1.2, -5.5], 40, 110, C.heat, 1],
  [44.0, 50.7, 'Gas pipe', [6, 12.6, -1.5], -60, -80, C.gas, 0],
  [44.8, 50.7, 'Gas holder (double membrane)', [20, 4.0, -12], -60, -130, C.gas, 0],
  [45.6, 50.7, 'Pressure relief valve', [26.2, 6.4, -9.5], 70, 60, C.equip, 0],
  [51.6, 60.7, 'Condensate trap (moisture)', [35, 2.0, 8], 40, 140, C.water, 1],
  [52.6, 60.7, 'Desulfurizer: removes H₂S', [39, 5.9, 8], -60, -60, C.gas, 0],
  [54.2, 60.7, 'Gas filter', [43, 1.8, 8], 30, 110, C.equip, 1],
  [55.0, 60.7, 'Blower', [45.9, 2.0, 8], 70, -70, C.equip, 1],
  [55.8, 60.7, 'Gas meter', [49.1, 1.8, 8.4], 60, 90, C.equip, 0],
  [56.4, 60.7, 'Optional upgrading: CO₂ removal (not in PFD)', [44.5, 3.2, -1.5], 40, -150, C.equip, 2],
  [61.6, 66.2, 'Gas engine', [57.7, 2.7, 3.7], -60, -110, C.equip, 0],
  [62.2, 66.2, 'Generator', [60.8, 2.1, 3.7], 50, -90, C.elec, 0],
  [63.0, 70.7, 'Electricity to the grid', [82, 9.0, 4], 40, -70, C.elec, 1],
  [64.0, 70.7, 'Transformer', [69, 3.6, 4], 60, 60, C.equip, 1],
  [66.4, 70.7, 'Heat exchanger', [60.3, 2.4, -3.2], -60, -90, C.heat, 1],
  [67.2, 70.7, 'Hot water to digester', [30, 2.0, -22], -40, 70, C.heat, 0],
  [67.8, 70.7, 'Site heat users', [67, 6.2, -18], 40, -60, C.heat, 1],
  [71.6, 74.4, 'Digestate pump', [-10.2, 1.1, -10.2], 50, 70, C.slurry, 1],
  [72.0, 74.8, 'Separator', [-16.2, 5.1, -16], -40, -90, C.equip, 1],
  [72.6, 75.0, 'Solid digestate', [-20.6, 1.0, -16], -60, 70, C.slurry, 0],
  [73.2, 76.2, 'Liquid digestate storage', [-30, 6.6, -22], 60, -80, C.slurry, 0],
  [75.6, 77.7, 'Tanker to farm crops', [-84, 2.5, -33.5], 40, -80, C.slurry, 1],
  [78.6, 82.6, 'Organic waste in', [-46, 5, -6], 40, 110, C.feed, 0],
  [79.0, 82.6, 'Electricity', [82, 9.0, 4], 40, -80, C.elec, 0],
  [79.4, 82.6, 'Heat', [67, 6.2, -18], 40, -60, C.heat, 0],
  [79.8, 82.6, 'Fertiliser', [-30, 6.6, -22], 60, -90, C.slurry, 0],
];
const CAPTIONS = [
  [0.5, 4.8, 'An industrial anaerobic digestion plant, scaled up from the supplied PFD. Units not in the PFD are marked illustrative.'],
  [5.4, 10.0, 'Trucks deliver food waste, vegetable residues and animal manure to the reception bunker.'],
  [10.0, 14.7, 'The organic waste is stored here before it is fed into the process.'],
  [15.4, 20.0, 'A conveyor feeds a shredder, which cuts the waste into smaller pieces.'],
  [20.0, 24.7, 'In the mixing tank it is blended into a pumpable slurry, so the digester gets a consistent feed.'],
  [25.4, 30.0, 'The feed pump sends slurry into the sealed digester. Mixers keep the contents moving, and no oxygen gets in.'],
  [30.0, 34.0, 'Hydrolysis breaks carbohydrates, proteins and fats into simpler molecules.'],
  [34.0, 38.0, 'Acidogenesis and acetogenesis convert these into acids, acetate, hydrogen and carbon dioxide.'],
  [38.0, 42.7, 'Methanogenic archaea turn them into biogas: mainly methane and carbon dioxide.'],
  [43.4, 47.0, 'Biogas collects under the gas-tight dome and flows to the gas holder.'],
  [47.0, 50.7, 'The double-membrane holder buffers the gas so it can be used at a steady rate.'],
  [51.4, 56.0, 'Moisture is removed first. The desulfurizer then takes out hydrogen sulphide, and a filter removes fine particles.'],
  [56.0, 60.7, 'This is gas cleaning, not upgrading. Removing CO₂ to make biomethane needs an extra unit, shown here only as an option.'],
  [61.4, 66.0, 'The cleaned biogas fuels a combined heat and power engine. Its generator supplies electricity to the grid.'],
  [66.0, 70.7, 'Engine heat is recovered in a heat exchanger. Hot water warms the digester and nearby buildings.'],
  [71.4, 75.0, 'Digestate leaves the digester. A separator splits it into solid and liquid fractions.'],
  [75.0, 77.7, 'Both can be used as fertiliser or soil improver when their quality and safety are suitable.'],
  [78.4, 82.6, 'Organic waste in. Electricity, heat and fertiliser out.'],
];

const STAGES = [
  ['Hydrolysis', 'Carbohydrates, proteins, fats → sugars, amino acids, fatty acids', 30.0, 34.0],
  ['Acidogenesis', '→ volatile fatty acids, alcohols, H₂, CO₂', 34.0, 36.0],
  ['Acetogenesis', '→ acetate, H₂, CO₂', 36.0, 38.0],
  ['Methanogenesis', '→ CH₄ + CO₂ (biogas)', 38.0, 42.8],
];

return {
  title: 'From Waste to Energy',
  subtitle: 'Industrial anaerobic digestion plant \u00b7 3D process walkthrough',
  duration: 83,
  scenes: SCENES, labels: LABELS, captions: CAPTIONS,
  steps: { t0: 26.2, t1: 42.9, heading: 'Four stages of anaerobic digestion', items: STAGES },
  legend: {
    items: [['Feedstock', C.feed], ['Slurry / digestate', C.slurry], ['Biogas', C.gas], ['Water', C.water], ['Heat', C.heat], ['Electricity', C.elec]],
    note: true, windows: [[0.8, 4.8, 'right'], [78.6, 83, 'left']],
  },
  thumb: { t: 36, camera: [[-16, 9, 30], [-6.5, 4.2, -1]], lines: ['From Waste', 'to Energy'], sub: 'How an industrial biogas plant works' },
  audio: { hum: [[61.8, 71, 1.0], [71, 83, 0.15]], rumble: [[5, 18.5]] },
  update: updateWorld,
};
}
