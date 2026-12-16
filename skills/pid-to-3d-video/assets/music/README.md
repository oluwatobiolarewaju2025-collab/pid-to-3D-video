# Default background music

Put your default track here as `default.mp3`. `make_video.py` uses it for every video unless a plant
sets `audio.music` or you pass `--music FILE`. If no track is found, it generates a soft ambient pad.

Music files are not committed to this repository (see `.gitignore`): most free stock-music licences
allow using a track inside your videos but not sharing the file on its own. Each user supplies their own.
You can also set `P3V_MUSIC=/path/to/track.mp3` or use `~/.config/pid-to-3d-video/default.mp3`.
