"""Create V6.1 delivery media after applying the config patch.
Requires FFmpeg, FFprobe and PHP on PATH; keeps original masters intact.
"""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
MEDIA = ROOT / 'assets/media/hero'

def run(*args):
    subprocess.run([str(a) for a in args], check=True)

for exe in ('ffmpeg', 'ffprobe', 'php'):
    if not shutil.which(exe):
        raise SystemExit(f'Missing executable on PATH: {exe}')
config = json.loads(subprocess.check_output(['php', '-r', 'echo json_encode(require "config/media.php");'], cwd=ROOT))['hero']['video']
for key, name in {'desktop':'hero-desktop-v6.1-web.mp4', 'mobile':'hero-mobile-v6.1.mp4', 'mobile_lite':'hero-mobile-v6.1-lite.mp4', 'desktop_poster':'hero-desktop-v6.1-poster.webp', 'mobile_poster':'hero-mobile-v6.1-poster.webp'}.items():
    if config.get(key) != 'assets/media/hero/' + name:
        raise SystemExit(f'Apply V6.1 config patch first: {key}')
masters = {k: MEDIA / f'hero-{k}-v6.1.mp4' for k in ('desktop', 'mobile')}
for k, path in masters.items():
    if not path.is_file():
        raise SystemExit(f'Missing master: {path}')
    info = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', str(path)]))['streams'][0]
    expected = (1920, 1080) if k == 'desktop' else (1080, 1920)
    if (info['width'], info['height']) != expected:
        raise SystemExit(f'Unexpected master dimensions: {path}: {info}')

# Stage all outputs before replacing any delivery asset.
with tempfile.TemporaryDirectory(prefix='v61-', dir=MEDIA) as temp:
    stage = Path(temp)
    for k, suffix, scale, crf in [('desktop','web','1920:1080',20), ('mobile','lite','720:1280',19)]:
        target = stage / f'hero-{k}-v6.1-{suffix}.mp4'
        print(f'Encoding {target.name}...', flush=True)
        run('ffmpeg','-hide_banner','-loglevel','error','-y','-i',masters[k],
            '-map','0:v:0','-an','-vf',f'scale={scale}:flags=lanczos',
            '-c:v','libx264','-preset','fast','-crf',crf,'-profile:v','high',
            '-pix_fmt','yuv420p','-g','60','-movflags','+faststart',target)
        poster = stage / f'hero-{k}-v6.1-poster.webp'
        run('ffmpeg','-hide_banner','-loglevel','error','-y','-i',target,
            '-frames:v','1','-vf','format=rgb24','-pix_fmt','bgra',
            '-c:v','libwebp','-lossless','1',poster)
    for path in stage.iterdir():
        target = MEDIA / path.name
        path.replace(target)
        print(f'{target.name}: {target.stat().st_size / 1_000_000:.2f} MB', flush=True)

# Inline previews are keyed by the active poster URLs.
run(sys.executable, ROOT / 'scripts/build-hero-previews.py')
print('V6.1 web media and matching inline previews ready.', flush=True)
