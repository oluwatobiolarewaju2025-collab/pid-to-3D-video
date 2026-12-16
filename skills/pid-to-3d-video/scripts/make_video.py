#!/usr/bin/env python3
"""pid-to-3D-video: render a plant module to an MP4 walkthrough, or bundle it as one HTML page.

Usage (PLANT is a plant module such as examples/biogas-industrial/plant.js):

  make_video.py check    PLANT                    load the page once, report errors, print the plan
  make_video.py stills   PLANT OUTDIR T [T ...]   full-size JPEG frames at times T (seconds) to look at
  make_video.py render   PLANT OUTDIR [--scenes 0 3 ...]
                                                  render scene clips (all, or only those listed) and assemble
  make_video.py assemble PLANT OUTDIR             join clips, add sound + subtitles, write thumbnail and script
  make_video.py audio    PLANT OUT.m4a            the sound bed only (to swap the sound of a finished video)
  make_video.py thumb    PLANT OUT.png            the thumbnail only
  make_video.py bundle   PLANT OUT.html           one self-contained interactive page (three.js from a CDN)

Needs: Python 3.10+, `pip install playwright`, a Chromium/Chrome (`playwright install chromium`, or set
CHROME_PATH), ffmpeg on PATH, and npm the first time (to fetch three.js). Rendering uses software WebGL
(SwiftShader) so it works without a GPU; set GPU=1 to use the GPU instead.

Background sound: --music FILE, else the plant's audio.music, else $P3V_MUSIC, else
assets/music/default.mp3 in the skill, else ~/.config/pid-to-3d-video/default.mp3, else a generated ambient pad.
Scene-change sound: --transition FILE, else audio.transition, else $P3V_TRANSITION, else assets/sfx/transition.*,
else ~/.config/pid-to-3d-video/transition.*, else a generated whoosh. Its loudest moment lands on each cut.
"""
import argparse, base64, functools, http.server, json, os, re, shutil, socketserver, subprocess, sys, tempfile, threading, time
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
ENGINE = SKILL / 'engine'
THREE_VERSION = '0.169.0'
THREE_CDN = f'https://cdn.jsdelivr.net/npm/three@{THREE_VERSION}/build/three.module.js'
FPS = 30


# ---------------------------------------------------------------- three.js + page
def vendor_three() -> Path:
    dst = ENGINE / 'vendor' / 'three.module.js'
    if dst.exists():
        return dst
    cache = SKILL / '.cache'
    print(f'Fetching three@{THREE_VERSION} with npm (one time)...', flush=True)
    subprocess.run(['npm', 'install', '--no-audit', '--no-fund', '--prefix', str(cache), f'three@{THREE_VERSION}'], check=True)
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(cache / 'node_modules' / 'three' / 'build' / 'three.module.js', dst)
    return dst


def plant_title(plant: Path) -> str:
    m = re.search(r"title:\s*'([^']+)'", plant.read_text(encoding='utf-8'))
    return m.group(1) if m else plant.parent.name


def serve(plant: Path):
    """Serve engine + plant from a temp folder; return (base_url, stop)."""
    vendor_three()
    root = Path(tempfile.mkdtemp(prefix='p3v-'))
    (root / 'engine').symlink_to(ENGINE, target_is_directory=True)
    (root / 'plant').symlink_to(plant.parent.resolve(), target_is_directory=True)
    html = (ENGINE / 'player.html').read_text(encoding='utf-8')
    html = html.replace('__TITLE__', plant_title(plant)).replace('__THREE__', './engine/vendor/three.module.js')
    html = html.replace('/*__BOOT__*/', f"import {{ run }} from './engine/engine.js';\nimport plant from './plant/{plant.name}';\nrun(plant);")
    (root / 'index.html').write_text(html, encoding='utf-8')
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    handler = functools.partial(Quiet, directory=str(root))
    srv = socketserver.TCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{srv.server_address[1]}/index.html?render', srv.shutdown


def open_page(p, url):
    args = [] if os.environ.get('GPU') == '1' else ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    exe = os.environ.get('CHROME_PATH')
    if not exe:
        for cand in ('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'):
            if Path(cand).exists() and not Path(p.chromium.executable_path).exists():
                exe = cand
                break
    b = p.chromium.launch(executable_path=exe, args=args) if exe else p.chromium.launch(args=args)
    page = b.new_page(viewport={'width': 1920, 'height': 1080})
    errs = []
    page.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'favicon' not in m.text and '404' not in m.text else None)
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url)
    try:
        page.wait_for_function('window.ready === true', timeout=180000)
    except Exception:
        b.close()
        sys.exit('The page did not load. Errors:\n' + '\n'.join(errs or ['(none reported; check the plant module syntax with node --check)']))
    return b, page, errs


def grab(page, js):
    return base64.b64decode(page.evaluate(js).split(',', 1)[1])


# ---------------------------------------------------------------- outputs
def tc(x):
    ms = int(round(float(x) * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f'{h:02}:{m:02}:{s:02},{ms:03}'


def write_srt(plan, path):
    with open(path, 'w', encoding='utf-8') as f:
        for i, (a, b, t) in enumerate(plan['captions'], 1):
            f.write(f'{i}\n{tc(a)} --> {tc(b)}\n{t}\n\n')


def write_script(plan, path):
    words = sum(len(c[2].split()) for c in plan['captions'])
    lines = [f"# {plan['title']}: narration script", '',
             f"Duration {plan['duration']:.0f} s · {words} words (~{words / plan['duration'] * 60:.0f} words per minute). "
             'The burnt-in captions and the .srt use these exact lines.', '']
    for i, (a, b, name) in enumerate(plan['scenes']):
        lines.append(f"### Scene {i + 1}: {name} ({int(a) // 60}:{int(a) % 60:02}–{int(b) // 60}:{int(b) % 60:02})")
        for c in plan['captions']:
            if a <= c[0] < b:
                lines.append(f"> **{int(c[0]) // 60}:{c[0] % 60:04.1f}** {c[2]}")
        lines.append('')
    Path(path).write_text('\n'.join(lines), encoding='utf-8')


MUSIC_DEFAULTS = [
    lambda: os.environ.get('P3V_MUSIC'),                                    # 1. environment variable
    lambda: str(SKILL / 'assets' / 'music' / 'default.mp3'),                # 2. the skill's own default track
    lambda: str(Path.home() / '.config' / 'pid-to-3d-video' / 'default.mp3'),  # 3. a per-user default
]


def find_music(explicit, plant: Path, plan):
    """Background music: --music > the plant's audio.music > the default track > generated ambient pad."""
    cands = [explicit, (plant.parent / plan['audio']['music']) if plan['audio'].get('music') else None] + [f() for f in MUSIC_DEFAULTS]
    for c in cands:
        if c and Path(c).is_file():
            return Path(c)
    return None


TRANSITION_DEFAULTS = [
    lambda: os.environ.get('P3V_TRANSITION'),
    lambda: next((str(p) for p in sorted((SKILL / 'assets' / 'sfx').glob('transition.*'))), None),
    lambda: next((str(p) for p in sorted((Path.home() / '.config' / 'pid-to-3d-video').glob('transition.*'))), None),
]
TRANSITION_LEN = 2.8   # seconds of the transition sound used at each scene change


def find_transition(explicit, plant: Path, plan):
    """Scene-change sound: --transition > the plant's audio.transition > the default file > a generated whoosh."""
    cands = [explicit, (plant.parent / plan['audio']['transition']) if plan['audio'].get('transition') else None] + [f() for f in TRANSITION_DEFAULTS]
    for c in cands:
        if c and Path(c).is_file():
            return Path(c)
    return None


def peak_time(path, span=TRANSITION_LEN):
    """Time (s) of the loudest moment in the first `span` seconds, so the hit lands on the cut."""
    import array
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-t', str(span), '-ac', '1', '-ar', '1000', '-f', 's16le', '-'], capture_output=True, check=True).stdout
    a = array.array('h', raw); w = 40
    if len(a) <= w:
        return 0.0
    env = [sum(abs(v) for v in a[i:i + w]) for i in range(0, len(a) - w, 5)]
    return env.index(max(env)) * 5 / 1000 + w / 2000


def make_audio(plan, path, music=None, transition=None):
    """Stereo AAC bed: background music (or a generated pad), plus quiet engine/vehicle cues and scene whooshes."""
    d = plan['duration']; cuts = [s[0] for s in plan['scenes'][1:]]
    wh = '+'.join(f'exp(-pow((t-{c})/0.22,2))' for c in cuts) or '0'
    hum = '+'.join(f'{lvl}*between(t,{a},{b})*min(1,(t-{a})*2)' for a, b, lvl in plan['audio'].get('hum', [])) or '0'
    rum = '+'.join(f'between(t,{a},{b})*min(1,(t-{a}))*min(1,({b}-t))' for a, b in plan['audio'].get('rumble', [])) or '0'
    eng = f"0.1*(sin(2*PI*50*t)+0.5*sin(2*PI*100*t)+0.3*sin(2*PI*150*t)+0.15*sin(2*PI*25*t))*({hum})+0.08*(sin(2*PI*38*t)+0.4*sin(2*PI*76*t))*({rum})"
    sfx_in = ['-f', 'lavfi', '-i', f"aevalsrc='{eng}':s=48000:d={d}", '-f', 'lavfi', '-i', f"aevalsrc='0.5*(random(0)*2-1)*({wh})':s=48000:d={d}"]
    if transition and not cuts:
        transition = None
    if transition:
        # the user's transition sound at every scene change, its loudest moment on the cut
        pk = peak_time(transition); L = TRANSITION_LEN; tmpd = Path(tempfile.mkdtemp(prefix='p3v-sfx-'))
        clip, track = tmpd / 'clip.wav', tmpd / 'transitions.wav'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-nostdin', '-i', str(transition), '-af',
                        f'atrim=0:{L},asetpts=N/SR/TB,afade=t=out:st={L - 0.6}:d=0.6,loudnorm=I=-18:TP=-3,aresample=48000,aformat=channel_layouts=stereo',
                        str(clip)], check=True)
        ins_t, fc_t = [], ''
        for k, c in enumerate(cuts):
            ins_t += ['-i', str(clip)]
            fc_t += f"[{k}]atrim={max(0.0, pk - c)},asetpts=N/SR/TB,adelay={int(max(0.0, c - pk) * 1000)}:all=1[y{k}];"
        fc_t += ''.join(f'[y{k}]' for k in range(len(cuts))) + f"amix=inputs={len(cuts)}:normalize=0:duration=longest,apad=whole_dur={d}[a]"
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-nostdin', *ins_t, '-filter_complex', fc_t, '-map', '[a]', '-t', str(d), str(track)], check=True)
        sfx_in = sfx_in[:4] + ['-i', str(track)]
    WH = '[N]aformat=channel_layouts=stereo,volume=0.55[wh];' if transition else 'bandpass=f=900:width_type=o:w=2,volume=[V],pan=stereo|c0=c0|c1=c0[wh];'.join(['[N]', ''])
    if music:
        # loop the track if it is shorter than the video, cut it to length, fade in and out
        ins = ['-stream_loop', '-1', '-i', str(music)] + sfx_in
        fc = (f"[0]atrim=0:{d},asetpts=N/SR/TB,aresample=48000,aformat=channel_layouts=stereo,afade=t=in:d=1.0,afade=t=out:st={d - 2.5}:d=2.5,"
              "loudnorm=I=-19:TP=-2:LRA=11,aresample=48000[bed];"
              "[1]lowpass=f=400,volume=0.6,pan=stereo|c0=c0|c1=c0[gen];" + WH.replace('[N]', '[2]').replace('[V]', '0.3') +
              "[bed][gen][wh]amix=inputs=3:normalize=0,alimiter=limit=0.89,aresample=48000[a]")
    else:
        pad = ("0.05*(sin(2*PI*110*t)+0.7*sin(2*PI*164.81*t)+0.5*sin(2*PI*220*t+0.3)+0.35*sin(2*PI*277.18*t)+0.25*sin(2*PI*329.63*t))*(0.75+0.25*sin(2*PI*0.1*t))|"
               "0.05*(sin(2*PI*110.35*t)+0.7*sin(2*PI*165.1*t)+0.5*sin(2*PI*220.6*t)+0.35*sin(2*PI*277.6*t)+0.25*sin(2*PI*330.1*t))*(0.75+0.25*sin(2*PI*0.1*t+1.5))")
        ins = ['-f', 'lavfi', '-i', f"aevalsrc='{pad}':s=48000:d={d}"] + sfx_in + ['-f', 'lavfi', '-i', f'anoisesrc=color=brown:amplitude=0.25:d={d}:r=48000']
        fc = ("[0]lowpass=f=900,volume=0.9[pad];[3]lowpass=f=350,highpass=f=40,volume=0.35,pan=stereo|c0=c0|c1=c0[amb];"
              "[1]lowpass=f=400,pan=stereo|c0=c0|c1=c0[gen];" + WH.replace('[N]', '[2]').replace('[V]', '0.5') +
              f"[pad][amb][gen][wh]amix=inputs=4:normalize=0,afade=t=in:d=1.2,afade=t=out:st={d - 2}:d=2,loudnorm=I=-20:TP=-2:LRA=11,aresample=48000[a]")
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *ins, '-filter_complex', fc, '-map', '[a]', '-t', str(d), '-ac', '2', '-c:a', 'aac', '-b:a', '192k', str(path)], check=True, stdin=subprocess.DEVNULL)


def render_scenes(page, plan, clips: Path, which):
    clips.mkdir(parents=True, exist_ok=True)
    for i in which:
        a, z, name = plan['scenes'][i]
        tmp, final = clips / f'scene{i}.part.mp4', clips / f'scene{i}.mp4'
        ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', '-',
                               '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS), str(tmp)], stdin=subprocess.PIPE)
        t0 = time.time()
        for f in range(round(a * FPS), round(z * FPS)):
            ff.stdin.write(grab(page, f'renderFrame({f / FPS})'))
        ff.stdin.close()
        if ff.wait() == 0:
            os.replace(tmp, final)
        print(f'scene {i} ({name}) done in {time.time() - t0:.0f}s', flush=True)


def assemble(plan, page, outdir: Path, name: str, music=None, transition=None):
    clips = outdir / 'clips'; ts = outdir / 'ts'; ts.mkdir(exist_ok=True)
    missing = [i for i in range(len(plan['scenes'])) if not (clips / f'scene{i}.mp4').exists()]
    if missing:
        sys.exit(f'Missing scene clips: {missing}. Run render first.')
    parts = []
    for i in range(len(plan['scenes'])):
        p = ts / f's{i}.ts'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(clips / f'scene{i}.mp4'), '-c', 'copy', '-bsf:v', 'h264_mp4toannexb', str(p)], check=True)
        parts.append(str(p))
    video = outdir / '_video.mp4'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', 'concat:' + '|'.join(parts), '-c', 'copy', '-r', str(FPS), str(video)], check=True)
    srt = outdir / f'{name} (English).srt'; write_srt(plan, srt)
    audio = outdir / '_audio.m4a'; make_audio(plan, audio, music, transition)
    print(f"Background sound: {music.name if music else 'generated ambient pad (no music file found)'}; "
          f"scene transitions: {transition.name if transition else 'generated whoosh'}")
    final = outdir / f'{name}.mp4'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(video), '-i', str(audio), '-i', str(srt), '-map', '0:v', '-map', '1:a', '-map', '2',
                    '-c:v', 'copy', '-c:a', 'copy', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng', '-movflags', '+faststart', str(final)], check=True)
    write_script(plan, outdir / f'{name} narration.md')
    (outdir / f'{name} thumbnail.png').write_bytes(grab(page, 'renderThumb()'))
    for p in (video, audio):
        p.unlink()
    shutil.rmtree(ts)
    print(f'Wrote {final}')


def bundle(plant: Path, out: Path):
    eng = (ENGINE / 'engine.js').read_text(encoding='utf-8')
    eng = re.sub(r'^export (const|function) ', r'\1 ', eng, flags=re.M)
    src = plant.read_text(encoding='utf-8')
    if re.search(r'^\s*import ', src, flags=re.M):
        sys.exit('A plant module must not import anything: everything it needs comes through `api`.')
    src = src.replace('export default function', 'const __plant = function', 1)
    html = (ENGINE / 'player.html').read_text(encoding='utf-8')
    html = html.replace('__TITLE__', plant_title(plant)).replace('__THREE__', THREE_CDN)
    html = html.replace('<!--HEAD_EXTRA-->', '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700;800&display=swap">')
    html = html.replace('/*__BOOT__*/', eng + '\n' + src + '\nrun(__plant);')
    out.write_text(html, encoding='utf-8')
    print(f'Wrote {out} ({out.stat().st_size // 1024} KB)')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['check', 'stills', 'render', 'assemble', 'audio', 'thumb', 'bundle'])
    ap.add_argument('plant', type=Path)
    ap.add_argument('out', type=Path, nargs='?')
    ap.add_argument('times', type=float, nargs='*')
    ap.add_argument('--scenes', type=int, nargs='*')
    ap.add_argument('--name', help='base name of output files (default: plant folder name)')
    ap.add_argument('--transition', help='sound played at each scene change (default: P3V_TRANSITION, then assets/sfx/transition.*, then ~/.config/pid-to-3d-video/transition.*)')
    ap.add_argument('--music', help='background music file (default: P3V_MUSIC, then assets/music/default.mp3, then ~/.config/pid-to-3d-video/default.mp3)')
    a = ap.parse_args()
    plant = a.plant.resolve()
    if a.cmd == 'bundle':
        return bundle(plant, a.out)
    from playwright.sync_api import sync_playwright
    url, stop = serve(plant)
    try:
        with sync_playwright() as p:
            b, page, errs = open_page(p, url)
            plan = page.evaluate('window.PLAN')
            name = a.name or plant.parent.name
            if a.cmd == 'check':
                page.evaluate(f"renderFrame({plan['scenes'][min(3, len(plan['scenes']) - 1)][0] + 2})")
                print(json.dumps({k: plan[k] for k in ('title', 'duration', 'scenes')}, indent=1))
                print(f"{len(plan['captions'])} captions, {sum(len(c[2].split()) for c in plan['captions'])} words")
            elif a.cmd == 'stills':
                a.out.mkdir(parents=True, exist_ok=True)
                for t in a.times:
                    (a.out / f't{t:05.1f}.jpg').write_bytes(grab(page, f'renderFrame({t})'))
                print(f'{len(a.times)} frames in {a.out}')
            elif a.cmd == 'thumb':
                a.out.write_bytes(grab(page, 'renderThumb()'))
            elif a.cmd == 'render':
                which = a.scenes if a.scenes else list(range(len(plan['scenes'])))
                render_scenes(page, plan, a.out / 'clips', which)
                if all((a.out / 'clips' / f'scene{i}.mp4').exists() for i in range(len(plan['scenes']))):
                    assemble(plan, page, a.out, name, find_music(a.music, plant, plan), find_transition(a.transition, plant, plan))
            elif a.cmd == 'assemble':
                assemble(plan, page, a.out, name, find_music(a.music, plant, plan), find_transition(a.transition, plant, plan))
            elif a.cmd == 'audio':
                make_audio(plan, a.out, find_music(a.music, plant, plan), find_transition(a.transition, plant, plan))
                print(f'Wrote {a.out}')
            if errs:
                print('PAGE ERRORS:', *errs[:20], sep='\n')
                if a.cmd == 'check':
                    sys.exit(1)
            b.close()
    finally:
        stop()


if __name__ == '__main__':
    main()
