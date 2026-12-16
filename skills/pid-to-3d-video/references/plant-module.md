# Plant module reference

A plant module is one ES module whose default export is a function. The engine calls it once with
`api`; the function builds the 3D scene and returns the timeline.

```js
export default function (api) {
  const { THREE, scene, M, C, V, mat, texFrom, clamp, lerp, sstep, easeIO, frac, rng, win,
          box, cylBetween, pipeRun, vcyl, makePath, valve, sleeve, particles, setP, initCols } = api;
  api.configure({ scale: 'industrial' });     // first: sets lights, shadows, fog, flow-stripe spacing
  // ... build the plant ...
  return { title, subtitle, duration, scenes, labels, captions, steps, legend, thumb, audio, update };
}
```

Rules: no `import` statements (everything comes through `api`, so `bundle` can inline the module), and
`update(t)` must depend only on `t`: compute positions from time, never accumulate state between frames.

## Coordinates and scale

Metres. `x` east, `y` up, `z` toward the default camera (south). Ground at `y = 0`.
`api.configure({ scale })`:

| scale | site size | shadows | flow stripes |
|---|---|---|---|
| `'household'` | ~30 m | 2048 px over ±24 m | short (`flowScale` 0.28) |
| `'industrial'` (default) | ~150 m | 4096 px over ±115 m | long (`flowScale` 1) |

Override any of `flowScale`, `fog: [near, far]`, `sunPos`, `sunTarget`, `shadow: {size, half: [x, z], near, far, normalBias}`, `near`, `far`.

## Building helpers

| helper | what it makes |
|---|---|
| `box(x0, x1, y0, y1, z0, z1, material, {cast, recv, parent})` | axis-aligned box by its extents |
| `vcyl(x, z, r, y0, y1, material, seg)` | vertical cylinder (tanks, vessels, columns) |
| `cylBetween(a, b, r, material)` | cylinder between two `Vector3` points (not added to the scene) |
| `pipeRun([V(...), ...], r, material)` | pipe along a polyline, with elbow balls |
| `makePath(points)` | `{ total, at(s) }` for moving particles along a route by distance `s` |
| `valve(pos, axis, stem, {scale, open})` | valve whose red lever turns open at time `open` (seconds; `Infinity` = stays shut) |
| `sleeve(points, r, kind, on, off)` | animated flow stripes on a pipe from time `on`; kinds: `gas`, `dirty` (gas with impurity specks), `clean`, `water`, `hot`, `steam`, `elec`, `dig` (slurry/digestate), `product` |
| `particles(n, geometry, material)` | `InstancedMesh` for solids, bubbles, drops; position with `setP(im, i, x, y, z, s, sy, rz, rx)` inside `update`, then `im.instanceMatrix.needsUpdate = true` |
| `initCols(im, i => 0xRRGGBB)` | per-particle colours |
| `M.*` | shared materials: `concrete`, `concreteIn`, `concreteBack`, `pipe`, `steel`, `dark`, `frame`, `yellowSteel`, `roof`, `green`, `white`, `brass`, `red`, `tank`, `vessel`, `plaster`, `glass`, `wood`, `black`, `tile`, `brick`, `soilSide`, `cropGreen`, `slurry`, `sludge`, `digestate`, `water`, `ghost` (for optional units) |
| `mat(color, roughness, metalness, extra)`, `texFrom(canvas)` | new materials and canvas textures |
| `sstep(a, b, t)`, `win(t, a, b, fade)`, `lerp`, `easeIO`, `frac`, `rng(seed)` | timing and maths |

### Cutaways

Two patterns, both in the examples:
- **Diorama section** (household): the ground ends in a vertical cut face at `z = 0`, drawn on a canvas
  texture with the cavities cut out (`destination-out`) and `alphaTest`. Each underground unit is a
  back-half shell (`LatheGeometry(..., Math.PI / 2, Math.PI)` or a `BackSide` box), with its contents
  drawn as flat section faces at `z ≈ 0.005`.
- **Fading front shell** (industrial): build the vessel's front and back halves separately; in `update`,
  fade the front half's materials (`transparent`, `opacity`, `depthWrite`) during the scenes that look
  inside, and show a group holding the section rim and contents.

## The timeline it returns

```js
return {
  title: 'From Waste to Energy',                 // opening title, thumbnail, page title
  subtitle: 'Industrial anaerobic digestion plant · 3D process walkthrough',
  duration: 83,
  scenes: [                                      // back-to-back, cover 0..duration
    { t0: 0, t1: 5, name: 'Overview', keys: [[[66, 66, 112], [23, 0, -8]], [[44, 64, 118], [21, 0, -8]]] },
    // keys: [cameraPosition, lookAtTarget] pairs; the camera follows a smooth curve through them.
    // optional ease: u => u'  to hold on one key longer (see the household 'Energy use' scene)
  ],
  labels: [ [t0, t1, 'Desulfurizer: removes H₂S', [x, y, z], dx, dy, C.gas, tag], ... ],
    // anchor point in the world; box offset dx, dy in pixels (negative dx puts it on the left);
    // tag 0 = none, 1 = 'illustrative' (not in the PFD), 2 = 'optional' (dashed box)
  captions: [ [t0, t1, 'One sentence of narration.'], ... ],   // also the .srt and narration.md
  steps: { t0, t1, heading: 'Four stages of anaerobic digestion', items: [[name, description, s0, s1], ...] },
  legend: { items: [['Biogas', C.gas], ...], note: true, windows: [[t0, t1, 'right' | 'left', y?]] },
  thumb: { t: 36, camera: [[x, y, z], [tx, ty, tz]], lines: ['From Waste', 'to Energy'], sub: '...' },
  audio: { music: 'song.mp3', transition: 'swoosh.wav', hum: [[t0, t1, level], ...], rumble: [[t0, t1], ...] },
    // music, transition: optional, relative to plant.js (default: the skill's default files); hum/rumble: engine and vehicle cues
  update(t) { ... },                             // move particles, fade shells, light lamps...
};
```

The engine fades to dark between scenes, numbers the scene chip, shows the title in the first scene,
and turns valves and flow sleeves on at their times. Keep captions short enough to read: about
2.5 to 3 words per second.

## Checklist for a good plant module

- Every unit, connection and flow direction matches the interpretation agreed with the user.
- Each scene's camera frames what the caption is about; labels sit inside the frame and don't overlap
  each other, the caption band (bottom 200 px) or the steps panel (top right).
- A flow starts when its valve opens; nothing flows before its source exists.
- Particle sizes suit the camera distance (a 0.03 m bubble is invisible from 30 m away).
- The closing shot shows the whole plant and its outputs.
