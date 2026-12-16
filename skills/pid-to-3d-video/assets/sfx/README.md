# Default transition sound

Put your scene-change sound here as `transition.wav` (or .mp3). `make_video.py` plays its first 2.8 s at
every scene change, with its loudest moment on the cut. Override per video with `--transition FILE` or the
plant's `audio.transition`. Without a file, a soft generated whoosh is used.

Sound files are not committed (see `.gitignore`): bring your own and check its licence.
