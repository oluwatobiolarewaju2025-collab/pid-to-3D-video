# pid-to-3D-video

**Turn a process flow diagram (PFD) or P&ID into a 3D animated process walkthrough video.** You describe
the plant as one JavaScript file. The engine animates it with cutaways, flowing material, labelled
equipment, captions and a guided camera, and renders it to MP4. It also writes the narration script,
subtitles, a thumbnail and an interactive 3D web page.

![Industrial anaerobic digestion plant, overview](docs/images/industrial-overview.jpg)

| Digester cutaway with the four stages of digestion | Gas cleaning, with upgrading shown only as an option |
|---|---|
| ![Digester cutaway](docs/images/industrial-digester.jpg) | ![Gas cleaning train](docs/images/industrial-gas-cleaning.jpg) |

| Household fixed-dome digester, built exactly to its PFD | Thumbnail |
|---|---|
| ![Household fixed-dome section](docs/images/household-section.jpg) | ![Thumbnail](docs/images/industrial-thumbnail.jpg) |

## What you get

| file | content |
|---|---|
| `<name>.mp4` | 1920×1080, 30 fps, H.264, stereo AAC, English subtitle track |
| `<name> (English).srt` | subtitles (the same lines as the burnt-in captions) |
| `<name> narration.md` | timed narration script, scene by scene, for a voice-over |
| `<name> thumbnail.png` | 1920×1080 title image |
| `walkthrough.html` | one self-contained interactive page: play, pause, scrub, jump to a scene |

## Use it in Claude

The repo is a Claude plugin with one skill, `pid-to-3d-video`. Attach a PFD and ask for a 3D animated
walkthrough. Claude writes a process interpretation, asks whether to stay faithful to the diagram or
scale it up (marking every added unit "illustrative"), agrees a storyboard with you, builds the plant
module, checks still frames, renders, and hands over the files.

- **Claude Code:** `/plugin marketplace add oluwatobiolarewaju2025-collab/pid-to-3D-video`, then
  `/plugin install pid-to-3d-video@pid-to-3d-video`.
- **Claude apps:** zip the `skills/pid-to-3d-video` folder and upload it as a skill.

## Run it yourself

```bash
pip install playwright && python -m playwright install chromium   # or set CHROME_PATH to an installed Chrome
# ffmpeg on PATH; npm is used once to fetch three.js 0.169.0

S=skills/pid-to-3d-video
python3 $S/scripts/make_video.py check  $S/examples/biogas-industrial/plant.js
python3 $S/scripts/make_video.py stills $S/examples/biogas-industrial/plant.js stills/ 2.5 33 56
python3 $S/scripts/make_video.py render $S/examples/biogas-industrial/plant.js out/
python3 $S/scripts/make_video.py bundle $S/examples/biogas-industrial/plant.js out/walkthrough.html
```

Rendering uses software WebGL, so it runs without a GPU (`GPU=1` to use one). On a 2-core machine
expect about 0.3 to 0.6 s a frame: an 80-second video takes 12 to 25 minutes. Scenes render to separate
clips, so you can redo one with `--scenes 4`.

### Background music and transition sound

Pass `--music song.mp3`, or set `audio: { music: 'song.mp3' }` in the plant. Otherwise the default track
is used: `skills/pid-to-3d-video/assets/music/default.mp3`, `$P3V_MUSIC`, or
`~/.config/pid-to-3d-video/default.mp3`. If none of these exists, a soft ambient pad is generated.
Music is looped or cut to the video's length, faded, and mixed under quiet engine cues.

Scene changes work the same way: `--transition swoosh.wav`, `audio.transition`, or a default at
`skills/pid-to-3d-video/assets/sfx/transition.wav` (or `$P3V_TRANSITION`). The first 2.8 seconds are
used, with the sound's loudest moment placed on each cut. Without one, a soft generated whoosh is used.

Sound files are not included in this repo: bring your own, and check their licences.

## How it works

```
PFD / P&ID ──► process interpretation ──► storyboard ──► plant.js ──► stills check ──► MP4 + script + page
```

- `engine/engine.js`: three.js runtime: lights, shadows, materials, pipes, valves, animated flow
  stripes, particles, labels with "illustrative" / "optional" tags, captions, colour key, a steps panel,
  the camera path, the interactive player and frame capture. Every frame is a pure function of time.
- `examples/*/plant.js`: a plant module builds the equipment and returns its timeline (scenes and camera
  keys, labels, captions). API: [references/plant-module.md](skills/pid-to-3d-video/references/plant-module.md).
- `scripts/make_video.py`: serves the page, films it scene by scene in headless Chrome, joins the clips
  frame-exactly, adds the sound bed and subtitles, and writes the script and thumbnail.

## Examples

| example | what it shows |
|---|---|
| [`biogas-household`](skills/pid-to-3d-video/examples/biogas-household/plant.js) | a household fixed-dome biogas system, exactly as its PFD shows it: W.C and animal shed, inlet, fixed-dome digester with water-seal cover, hydraulic displacement into the outlet chamber, gas meter, desulfurizer, stove, water heater, generator and lamps, storage pool, farm crops (81 s) |
| [`biogas-industrial`](skills/pid-to-3d-video/examples/biogas-industrial/plant.js) | the same process scaled up: reception, shredding and mixing, a cutaway digester, double-membrane gas holder, gas cleaning (upgrading ghosted as optional), CHP with heat recovery, separator and digestate storage, tanker to fields (83 s) |

## Accuracy

These are engineering visualisations, not designs. The skill follows the source diagram. Any unit the
diagram doesn't show is tagged on screen. No temperatures, pressures, flow rates or capacities are
invented. Mechanisms are labelled schematic where they are. Dimensions are representative, for
visualisation only.

## Related

[pid-to-layout](https://github.com/oluwatobiolarewaju2025-collab/pid-to-layout) makes equipment layouts
(plot plans) from a P&ID. It is a separate project.

## Licence

MIT © 2026 Oluwatobi Benjamin Olarewaju. three.js is MIT-licensed and the Inter font is under the SIL
Open Font License; neither is bundled here.
