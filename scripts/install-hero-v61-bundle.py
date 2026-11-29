"""Install the pre-encoded V6.1 assets without FFmpeg or FFprobe.
Run from anywhere: python scripts/install-hero-v61-bundle.py <zip>
Only managed delivery files are replaced; masters and config/media.php stay intact.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from datetime import datetime
import zipfile

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = json.loads(Path(__file__).with_name('hero-v61-bundle-manifest.json').read_text(encoding='utf-8'))
PREFIX = 'assets/media/hero/'
EXPECTED = {
    'desktop': PREFIX + 'hero-desktop-v6.1-web.mp4',
    'mobile': PREFIX + 'hero-mobile-v6.1.mp4',
    'mobile_lite': PREFIX + 'hero-mobile-v6.1-lite.mp4',
    'desktop_poster': PREFIX + 'hero-desktop-v6.1-poster.webp',
    'mobile_poster': PREFIX + 'hero-mobile-v6.1-poster.webp',
    'mobile_quality': 'lite',
}

def sha(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundle', type=Path)
    parser.add_argument('--php', default='php', help='PHP CLI executable path if not on PATH')
    parser.add_argument('--check', action='store_true', help='validate only; do not write files')
    args = parser.parse_args()
    # Refuse to install onto the wrong config instead of rewriting custom paths.
    php = shutil.which(args.php)
    if not php:
        raise SystemExit('PHP CLI not found. Supply --php "C:\\path\\to\\php.exe".')
    config = json.loads(subprocess.check_output([php, '-r', 'echo json_encode(require "config/media.php");'], cwd=ROOT))['hero']
    mismatch = [k for k,v in EXPECTED.items() if config.get('video', {}).get(k) != v]
    if config.get('mode') != 'video' or config.get('url') != EXPECTED['desktop_poster'] or mismatch:
        raise SystemExit('V6.1 media config is not active or differs: ' + ', '.join(mismatch) + '. Do not force-install; inspect config/media.php.')
    for name, expected in MANIFEST['masters'].items():
        path = ROOT / name
        if not path.is_file() or sha(path) != expected:
            raise SystemExit(f'Missing or different V6.1 master: {name}. Restore the supplied original before continuing.')
    with tempfile.TemporaryDirectory(prefix='hero-v61-', dir=ROOT) as temporary:
        stage = Path(temporary)
        with zipfile.ZipFile(args.bundle) as archive:
            if set(archive.namelist()) != set(MANIFEST['assets']) or len(archive.namelist()) != len(MANIFEST['assets']):
                raise SystemExit('Unexpected archive entries; use the matching supplied zip.')
            for name, expected in MANIFEST['assets'].items():
                dest = stage / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(name) as source, dest.open('wb') as output:
                    shutil.copyfileobj(source, output)
                if sha(dest) != expected:
                    raise SystemExit(f'Checksum failed: {name}')
        print('Config, masters and all five delivery files verified.')
        if args.check:
            return
        changes = [name for name, expected in MANIFEST['assets'].items() if not (ROOT/name).is_file() or sha(ROOT/name) != expected]
        if not changes:
            print('Already installed. No changes made.'); return
        backup = ROOT / '.hero-v61-backups' / datetime.now().strftime('%Y%m%d-%H%M%S-%f')
        # Back up every existing changed destination before publishing any file.
        for name in changes:
            target = ROOT/name
            if target.is_file():
                saved=backup/name;saved.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(target,saved)
        published=[]
        try:
            for name in changes:
                target=ROOT/name;target.parent.mkdir(parents=True,exist_ok=True)
                os.replace(stage/name,target);published.append(name)
        except OSError:
            for name in reversed(published):
                saved=backup/name;target=ROOT/name
                if saved.is_file(): shutil.copy2(saved,target)
                else: target.unlink(missing_ok=True)
            raise
        for name in changes: print('Installed:',name)
        if backup.exists(): print('Previous files backed up to:',backup)
        print('Ready. No FFmpeg required. Do not run prepare-hero-v61.py again.')

if __name__ == '__main__':
    main()
