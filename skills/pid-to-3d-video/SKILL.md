---
name: pid-to-3d-video
description: "Turn a process flow diagram (PFD), P&ID or equipment list into a 3D animated process walkthrough: an MP4 video (1920x1080, 30 fps, H.264, stereo sound, English subtitles), a timed narration script, a thumbnail and an interactive 3D web page. Builds the plant as code with three.js (cutaways, animated flows, labelled equipment, captions, camera path), checks still frames, then renders scene by scene with headless Chrome and ffmpeg. Use when the user wants a 3D animation, explainer video or walkthrough of a process plant, unit operation or energy system from a PFD/P&ID (biogas, water treatment, refinery units, hydrogen, solar thermal and similar). Not for 2D PFD drawing, equipment layout/plot plans (use pid-to-layout) or photoreal Blender renders."
---

# PFD / P&ID to 3D walkthrough video

A plant is one JavaScript **plant module** (`plant.js`). It builds the equipment with the engine's
helpers and returns a timeline. The **engine** (`engine/engine.js`) does the rest: lights, flow
indicators, valves, labels, captions, colour key, steps panel, camera, player and frame capture.
`scripts/make_video.py` renders, assembles and bundles. Every frame is a pure function of time, so any
frame or scene can be rendered on its own.

`<skill>` = this skill's folder. Two complete examples:
- `examples/biogas-household/plant.js`: built strictly to a PFD (underground cutaway diorama).
- `examples/biogas-industrial/plant.js`: the same PFD scaled up, extra units tagged "illustrative".

## Workflow

1. **Read the diagram and write a process interpretation before building anything.** List every unit
   and item of equipment, the material, gas and energy flows and their directions, the connections,
   the final products, and every label you are unsure of (say which reading you chose). Keep the PFD's
   process order.
2. **Settle the one decision that changes everything: scale.** A small PFD (household, pilot) and a
   brief that describes an industrial plant conflict. Ask: *faithful to the PFD*, or *industrial
   reinterpretation with every unit not in the PFD tagged "illustrative"*. Never add units silently.
3. **Propose a storyboard**: a table of scenes with durations (typically 8 to 10 scenes, 60 to 90 s;
   opening and closing about 5 s, the core unit operation about 18 s) and what each shows. Start
   building once it is agreed, or once the user says go.
4. **Write the plant module.** Copy the closer example to `<project>/plant.js` and replace its
   contents. Read `references/plant-module.md` for the API. Build in this order: ground and site, each
   unit (with a cutaway where its inside is the point), pipes, valves, flow sleeves, particles, then the
   timeline (scenes with camera keys, labels, captions, steps panel, legend, thumbnail, audio cues).
5. **Check before any full render.** Run `make_video.py check` (must report no page errors), then
   `make_video.py stills` at the busiest moment of every scene and *look at them*. Fix: labels cut
   off at the edge or overlapping, equipment hiding what the scene is about, a camera too close or
   too far, flows starting before the valve opens. Iterate on stills; they take about a second each.
6. **Render** with `make_video.py render <plant> <outdir>`. On 2 CPU cores and no GPU, expect about
   0.3 to 0.6 s per frame (an 80 s video is 2,400 frames, 12 to 25 minutes). Run it in the background
   and tell the user how long it will take. To redo one scene: `render ... --scenes 4` re-renders that
   clip and reassembles.
7. **Verify the MP4**: extract a frame from each scene with ffmpeg and look at them; confirm duration,
   1920x1080, 30 fps, audio and subtitle streams (`ffprobe`).
8. **Background sound.** If the user gives a music file, pass it with `--music FILE` (or set
   `audio.music` in the plant). Otherwise the skill's default track is used
   (`assets/music/default.mp3`, or `$P3V_MUSIC`, or `~/.config/pid-to-3d-video/default.mp3`), and only
   if none exists a generated ambient pad. The music is looped or cut to length with fades and mixed
   at about -19 LUFS under quiet engine cues, leaving room for a voice-over. Scene changes get the
   user's transition sound if given (`--transition FILE` or `audio.transition`), else the default
   (`assets/sfx/transition.*`, `$P3V_TRANSITION`, `~/.config/pid-to-3d-video/transition.*`), else a
   generated whoosh; its first 2.8 s are used, with its loudest moment placed on each cut. To
   change the sound of a finished video without re-rendering: `make_video.py audio plant.js bed.m4a`,
   then remux with `ffmpeg -i video.mp4 -i bed.m4a -map 0:v -map 1:a -map 0:s? -c copy`.
9. **Deliver**: `<name>.mp4`, `<name> thumbnail.png`, `<name> narration.md`, `<name> (English).srt`,
   and the interactive page from `make_video.py bundle` (publish it as a web page if the session can).
   Say plainly what the brief asked for that this does not provide (see Limits).

## Accuracy rules (these are what make it an engineering animation, not a cartoon)

- The PFD is the primary reference. Do not add process units it does not support unless they are
  tagged `illustrative` on screen (label tag `1`), and listed in the narration notes.
- Show **no invented numbers**: no temperatures, pressures, flow rates, capacities or efficiencies.
  Dimensions are representative and only for visualisation.
- Separate concepts that are often confused. For biogas: gas *cleaning* (H₂S, moisture, particulates)
  is not *upgrading* (CO₂ removal to biomethane). If upgrading is not in the PFD, show it only as an
  `optional` ghosted unit (label tag `2`) with its valve closed, or not at all.
- Biology and chemistry are schematic: label them "(schematic)" and state mechanisms correctly
  (e.g. the four stages of anaerobic digestion; methanogens are archaea).
- Flows start only when their valve opens or their upstream unit runs; gas is visually different from
  liquids and solids (sleeves vs particles, colour key).
- Hedge end uses where safety matters ("digestate can be used as fertiliser when its quality and
  safety are suitable").
- Keep the colour code consistent: feedstock green, slurry/digestate brown, biogas yellow, water blue,
  heat orange, electricity pale yellow, equipment grey (`C` in the engine).

## Commands

```bash
python3 <skill>/scripts/make_video.py check    plant.js
python3 <skill>/scripts/make_video.py stills   plant.js stills/ 2.5 12 33 46 59 73 79
python3 <skill>/scripts/make_video.py render   plant.js out/                 # all scenes + assemble
python3 <skill>/scripts/make_video.py render   plant.js out/ --scenes 3 4    # redo two scenes
python3 <skill>/scripts/make_video.py render   plant.js out/ --music song.mp3  # the user's own music
python3 <skill>/scripts/make_video.py audio    plant.js bed.m4a             # sound bed only
python3 <skill>/scripts/make_video.py bundle   plant.js out/walkthrough.html # one interactive page
```

Needs Python 3.10+, `pip install playwright` and a Chromium/Chrome (`python -m playwright install
chromium`, or set `CHROME_PATH`), ffmpeg, and npm the first time (fetches three.js 0.169.0 into
`engine/vendor/`). Rendering uses software WebGL (SwiftShader); `GPU=1` uses the GPU.

## Limits

- three.js, not Blender: clean engineering-style 3D, not photoreal, and no `.blend` file. The plant
  module is the editable source.
- No voice-over: the video carries burnt-in captions, a soft subtitle track and background music; `narration.md` is timed for a narrator to record over it.
- Preliminary visualisation. It does not replace design drawings, HAZOP or layout reviews.
