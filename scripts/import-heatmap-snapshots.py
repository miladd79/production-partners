"""Validate and copy a full local snapshot run into the private heatmap reference library."""
import argparse
import hashlib
import itertools
import json
import os
import re
import shutil
import struct
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROFILES = {'desktop': (1920, 1080), 'tablet': (820, 1180), 'mobile': (390, 844)}
THEMES = ('dark', 'light')
SECTIONS = ('hero-experience', 'beyond-design', 'why-partner', 'white-label-partnership', 'how-we-work', 'testimonials', 'faq', 'project-handoff', 'site-footer')


def expected_files():
    result = set()
    for p, t in itertools.product(PROFILES, THEMES):
        states = {
            'hero-experience': [(f'p{i}', 'hero-viewport') for i in range(11)],
            'beyond-design': [('default', 'section')],
            'why-partner': [(x, 'section') for x in ('print', 'fabricate', 'install')],
            'white-label-partnership': [('default', 'section')],
            'how-we-work': [(f'a{i}', 'section') for i in (range(1, 2) if p == 'desktop' else range(1, 5))],
            'testimonials': [(f'r{i}-s{n}', 'section') for n in [{'desktop': 4, 'tablet': 2, 'mobile': 1}[p]] for i in range(0, 8, n)],
            'faq': [(f'g{g}-q{q}', 'section') for g in range(4) for q in (['0', '1', '2'] if p == 'desktop' else ['0', '1', '2', 'none'])],
            'project-handoff': [(f'step{i}', 'section') for i in range(1, 5)] + [('step4', 'confirmation-dialog')],
            'site-footer': [('default', 'section')],
        }
        for section, variants in states.items():
            for state, variant in variants:
                result.add(f'{p}/{t}/{section}/{state}-{variant}.png')
    return result


def validate(source, layout):
    source = source.resolve(strict=True)
    raw = (source / 'manifest.json').read_bytes()
    if len(raw) > 2 * 1024 * 1024:
        raise ValueError('Manifest too large')
    m = json.loads(raw)
    if m.get('schema') != 1 or m.get('complete') is not True or m.get('errors') != [] or m.get('layout_version') != layout or not re.fullmatch(r'[a-f0-9]{40}', m.get('git_commit', '')):
        raise ValueError('Invalid or incomplete manifest / layout')
    custom = m.get('custom_viewport')
    dims = dict(PROFILES)
    if custom:
        profile, size, section = custom['profile'], custom['size'], custom['section']
        if not re.fullmatch(r'[1-9][0-9]{2,3}x[1-9][0-9]{2,3}', size):
            raise ValueError('Invalid custom viewport')
        w, h = map(int, size.split('x'))
        bucket = 'mobile' if w < 768 else 'tablet' if w < 1024 else 'desktop'
        if not (320 <= w <= 4096 and 300 <= h <= 2160) or profile != bucket or section not in (*SECTIONS, 'site-header') or m.get('requested_profiles') != [profile] or m.get('requested_sections') != [section]:
            raise ValueError('Invalid custom capture scope')
        dims[profile] = (w, h)
        themes = m.get('requested_themes')
        if not themes or any(t not in THEMES for t in themes):
            raise ValueError('Invalid capture themes')
        # Allow only known physical reference states, even if responsive pagination differs.
        known = {x.split('/', 3)[3] for x in expected_files() if x.split('/')[2] == section}
        if section == 'site-header':
            known = {'default-section.png'}
        elif section == 'how-we-work':
            known.add('default-section.png')
        elif section == 'hero-experience':
            known.add('default-hero-static.png')
        expected = {f'{profile}/{t}/{section}/{name}' for t in themes for name in known}
    else:
        expected = ({f'{p}/{t}/site-header/default-section.png' for p,t in itertools.product(PROFILES,THEMES)} if m.get('requested_sections')==['site-header'] else expected_files())
    files = set()
    for s in m['snapshots']:
        rel = s['file']
        if rel not in expected or rel in files:
            raise ValueError('Unexpected or duplicate capture: ' + rel)
        files.add(rel)
        p, t, section, file = rel.split('/')
        g = s['geometry']
        if s['profile'] != p or s['section'] != section or g['theme'] != t or g['bucket'] != p or g['state'] != s['state'] or file != s['state'] + '-' + s['variant'] + '.png':
            raise ValueError('Metadata mismatch: ' + rel)
        if (g['viewport']['width'], g['viewport']['height']) != dims[p] or g['viewport']['dpr'] != 1 or s['overlay_eligible'] is not False:
            raise ValueError('Unexpected capture geometry: ' + rel)
        image = (source / rel).resolve(strict=True)
        if not image.is_relative_to(source) or not image.is_file() or image.stat().st_size > 30 * 1024 * 1024:
            raise ValueError('Unsafe image path')
        data = image.read_bytes()
        if data[:8] != b'\x89PNG\r\n\x1a\n' or data[12:16] != b'IHDR' or hashlib.sha256(data).hexdigest() != s['sha256']:
            raise ValueError('PNG/hash mismatch: ' + rel)
        w, h = struct.unpack('>II', data[16:24])
        if (w, h) != (s['png']['width'], s['png']['height']) or not (0 < w <= 4096 and 0 < h <= 20000):
            raise ValueError('PNG dimension mismatch: ' + rel)
        if s['variant'] == 'section' and (s['coordinate_space'] != 'section-box' or abs(w-g['width']) > 2 or abs(h-g['height']) > 2):
            raise ValueError('Section bounds mismatch: ' + rel)
    if custom:
        if not files or {p.split('/')[1] for p in files} != set(themes):
            raise ValueError('Incomplete custom reference capture')
    elif files != expected:
        raise ValueError(f'Full capture required; missing {len(expected-files)} files')
    return m, raw


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source', type=Path, help='Full run directory containing manifest.json')
    p.add_argument('--destination', type=Path)
    args = p.parse_args()
    layout = re.search(r"const PP_ANALYTICS_LAYOUT='([^']+)'", (ROOT / 'partner-console/analytics.php').read_text(encoding='utf8')).group(1)
    m, raw = validate(args.source, layout)
    library = ROOT.parent / 'production-partners-heatmap-library'
    custom = m.get('custom_viewport')
    default_dest = (library / (layout + '-custom') / custom['profile'] / custom['size'] / custom['section']) if custom else (library / (layout + ('-header' if m.get('requested_sections')==['site-header'] else '')))
    dest = (args.destination or default_dest).resolve()
    if dest.is_relative_to(ROOT.resolve()):
        raise SystemExit('Destination must be outside the public repository')
    if dest.exists():
        old = dest / 'manifest.json'
        if old.is_file() and old.read_bytes() == raw:
            validate(dest, layout)
            print('Already imported:', dest)
            return
        raise SystemExit('Destination exists; choose a new private directory, do not overwrite a versioned library.')
    dest.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix='.heatmap-import-', dir=dest.parent))
    try:
        for s in m['snapshots']:
            rel = s['file']
            target = staging / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(args.source / rel, target)
        (staging / 'manifest.json').write_bytes(raw)
        validate(staging, layout)
        if dest.exists():
            raise RuntimeError('Destination appeared during import')
        os.rename(staging, dest)
    finally:
        if staging.exists():
            shutil.rmtree(staging)
    print(f"Imported {len(m['snapshots'])} verified PNGs into:\n{dest}")


if __name__ == '__main__':
    main()
