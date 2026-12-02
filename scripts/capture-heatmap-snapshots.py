"""Capture versioned landing references on a local server; never write CRM or analytics."""
import argparse
import hashlib
import json
import re
import struct
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PROFILES = {'desktop': (1920, 1080, False), 'tablet': (820, 1180, True), 'mobile': (390, 844, True)}
SECTIONS = ['hero-experience', 'beyond-design', 'why-partner', 'white-label-partnership', 'how-we-work', 'testimonials', 'faq', 'project-handoff', 'site-footer']
THEMES = ['dark', 'light']
MOCK_REFERENCE = 'PP-7K9M2X4R'


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, text=True).strip()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def local_origin(value):
    u = urlsplit(value)
    if u.scheme != 'http' or u.hostname not in ('localhost', '127.0.0.1') or u.username or u.password or u.path not in ('', '/') or u.query or u.fragment or not u.port:
        raise ValueError('Use an explicit local HTTP origin, e.g. http://127.0.0.1:8001')
    return f'{u.scheme}://{u.netloc}'


def request_action(origin, url, method, mock):
    u = urlsplit(url)
    if f'{u.scheme}://{u.netloc}' != origin:
        return 'block'
    if mock and method == 'POST' and u.path == '/api/inquiries/index.php':
        return 'mock'
    if method not in ('GET', 'HEAD') or u.path.startswith(('/api/', '/partner-console/', '/dev/', '/tests/')):
        return 'block'
    return 'allow'


def install_network_guard(context, origin, state):
    def handler(route):
        action = request_action(origin, route.request.url, route.request.method, state['mock'])
        if action == 'mock':
            state['mocked'] += 1
            route.fulfill(status=201, json={'ok': True, 'reference': MOCK_REFERENCE})
        elif action == 'allow':
            route.continue_()
        else:
            route.abort()
    context.route('**/*', handler)


def png_size(data):
    if data[:8] != b'\x89PNG\r\n\x1a\n' or data[12:16] != b'IHDR':
        raise ValueError('Invalid PNG')
    return struct.unpack('>II', data[16:24])


def tracking_contract():
    js_bytes = (ROOT / 'assets/js/analytics.js').read_bytes()
    js = js_bytes.decode('utf-8').replace('\r\n', '\n')
    php = (ROOT / 'partner-console/analytics.php').read_text(encoding='utf-8')
    layout = re.search(r"const PP_ANALYTICS_LAYOUT='([^']+)'", php).group(1)
    registry = re.search(r'const registry=(\[[^\n]+\]);', js).group(1)
    # Capture the unchanged physical stage; analytics now has two independent regions.
    tracked = json.loads(registry.replace("'", '"'))
    expected = ['site-header', 'hero-intro', 'work-section'] + SECTIONS[1:]
    if tracked != expected or not re.fullmatch(r'[a-z0-9.-]{1,32}', layout) or f"layout:'{layout}'" not in js:
        raise RuntimeError('Collector contract changed; update the capture script before proceeding.')
    state = js[js.index(' function state(el){'):js.index(' function enqueue(')]
    # Only the shared-stage visual state is used for hero snapshots; state() also
    # references stageState for the new logical regions, which are not captured here.
    observe = "(id)=>{const int=(v,min,max)=>Math.max(min,Math.min(max,Math.round(v)));" + state + """
      const el=document.getElementById(id),r=el.getBoundingClientRect();
      return {state:state(el),theme:document.documentElement.dataset.theme,
        width:r.width,height:r.height,left:r.left+scrollX,top:r.top+scrollY,
        viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},
        bucket:innerWidth<768?'mobile':innerWidth<1024?'tablet':'desktop',
        scrolls:[...el.querySelectorAll('.hww-board,.pp-faq-category-grid,.wp-tabs')].map(n=>({left:n.scrollLeft,width:n.clientWidth,scrollWidth:n.scrollWidth})),
        heroMode:id==='hero-experience'?el.dataset.motionMode||null:null};}
    """
    return layout, observe, digest(js_bytes)


class Capture:
    def __init__(self, page, profile, theme, output, manifest, observe, route_state):
        self.page, self.profile, self.theme, self.output = page, profile, theme, output
        self.manifest, self.observe, self.route_state = manifest, observe, route_state

    def state(self, section):
        return self.page.evaluate(self.observe, section)

    def take(self, section, expected=None, variant='section', target=None):
        p = self.page
        loc = p.locator('#' + section)
        if variant == 'section' and section != 'site-header':
            loc.scroll_into_view_if_needed()
        p.evaluate("id=>{for(const im of document.getElementById(id).querySelectorAll('img[loading=lazy]'))im.loading='eager';document.activeElement?.blur();}", section)
        p.wait_for_function('document.fonts.status === "loaded"')
        p.wait_for_function("id=>[...document.getElementById(id).querySelectorAll('img')].filter(i=>i.getClientRects().length && (i.currentSrc||i.getAttribute('src'))).every(i=>i.complete&&i.naturalWidth>0)", arg=section, timeout=20000)
        p.wait_for_timeout(350)
        before = self.state(section)
        actual = before['state']
        if expected is not None and expected != actual:
            raise RuntimeError(f'{section}: expected {expected}, observed {actual}')
        w_expected, h_expected, _ = PROFILES[self.profile]
        if before['viewport']['width'] != w_expected or before['viewport']['height'] != h_expected:
            raise RuntimeError('Unexpected CSS viewport: ' + str(before['viewport']))
        if before['theme'] != self.theme or before['width'] <= 0 or before['height'] <= 0:
            raise RuntimeError('Invalid section geometry or theme')
        path = Path(self.profile, self.theme, section, actual + '-' + variant + '.png')
        dest = self.output / path
        if dest.exists():
            raise RuntimeError('Duplicate capture: ' + str(path))
        options = dict(animations='disabled', caret='hide', scale='css', timeout=30000)
        if variant == 'hero-viewport':
            data = p.screenshot(**options)
        else:
            data = (p.locator(target) if target else loc).screenshot(**options) if section == 'site-header' else (p.locator(target) if target else loc).screenshot(style='#site-header{visibility:hidden!important}', **options)
        after = self.state(section)
        w, h = png_size(data)
        if any(before[k] != after[k] for k in ('state', 'theme', 'viewport', 'scrolls')) or any(abs(before[k] - after[k]) > 1 for k in ('width', 'height')):
            raise RuntimeError('Layout or state changed during capture: ' + str(path))
        if variant == 'section' and (abs(w - after['width']) > 2 or abs(h - after['height']) > 2):
            raise RuntimeError('PNG does not match section bounds: ' + str(path))
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        self.manifest['snapshots'].append({'file': path.as_posix(), 'sha256': digest(data), 'profile': self.profile, 'section': section, 'state': actual, 'variant': variant, 'coordinate_space': 'section-box' if variant == 'section' else 'viewport' if variant == 'hero-viewport' else 'reference-only', 'png': {'width': w, 'height': h}, 'geometry': after, 'overlay_eligible': False, 'reference_only_reason': 'Historical events lack exact viewport and state geometry.'})
        print('OK', path.as_posix(), f'{w}x{h}', flush=True)

    def run_section(self, section):
        p = self.page
        root = p.locator('#' + section)
        if section == 'site-header':
            p.evaluate('()=>{window.__PP_BOOT_SCROLL__?.release();window.scrollTo({top:0,behavior:"instant"});}')
            self.take(section, 'default')
        elif section == 'hero-experience':
            p.evaluate('()=>window.__PP_BOOT_SCROLL__?.release()')
            if not p.evaluate('()=>window.__PP_HERO__?.motion === true'):
                self.take(section, variant='hero-static')
                self.manifest['notes'].append(f'{self.profile}/{self.theme}: static hero; no motion states fabricated')
                return
            for n in range(11):
                p.evaluate('n=>{const h=window.__PP_HERO__;h.stageScroll?.cancel();window.scrollTo({top:scrollY+h.track.getBoundingClientRect().top+h.distance*n/10,behavior:"instant"});h.render();}', n)
                p.wait_for_timeout(200)
                self.take(section, f'p{n}', 'hero-viewport')
        elif section == 'why-partner':
            for key in ('print', 'fabricate', 'install'):
                root.locator(f'[data-wp-tab="{key}"]').click()
                self.take(section, key)
        elif section == 'how-we-work':
            if root.locator('.hww-scroll-nav').is_visible():
                for n in range(4):
                    root.locator(f'[data-hww-go="{n}"]').click()
                    p.wait_for_timeout(300)
                    self.take(section, f'a{n+1}')
            else:
                self.take(section)
                self.manifest['notes'].append(f'{self.profile}/{self.theme}: desktop HWW board shows all four stages together')
        elif section == 'testimonials':
            prev, nxt = root.locator('[data-ts-prev]'), root.locator('[data-ts-next]')
            for _ in range(8):
                if prev.is_disabled():
                    break
                prev.click()
            for _ in range(8):
                self.take(section)
                if nxt.is_disabled():
                    break
                nxt.click()
        elif section == 'faq':
            for g in range(4):
                root.locator(f'[data-group="{g}"]').click()
                for q in range(3):
                    button = root.locator(f'[data-set="{g}"] [data-question="{q}"]')
                    if button.get_attribute('aria-expanded') != 'true':
                        button.click()
                    self.take(section, f'g{g}-q{q}')
                button.click()
                if self.state(section)['state'] == f'g{g}-qnone':
                    self.take(section, f'g{g}-qnone')
        elif section == 'project-handoff':
            self.take(section, 'step1')
            root.locator('[data-service="Print"]').click()
            root.locator('#pp-ph-continue').click()
            self.take(section, 'step2')
            for field, value in {'brief': 'Reference snapshot only. Sample project.', 'name': 'Sample Studio', 'email': 'snapshot@example.invalid'}.items():
                root.locator('#pp-ph-' + field).fill(value)
            root.locator('[data-step="2"] button[type="submit"]').click()
            self.take(section, 'step3')
            self.route_state['mock'] = True
            try:
                root.locator('#pp-ph-send').click()
                p.wait_for_function("document.querySelector('#project-handoff').dataset.stepCurrent==='4'")
                if self.route_state['mocked'] != 1:
                    raise RuntimeError('Receipt did not use exactly one isolated mock')
                self.take(section, 'step4', 'confirmation-dialog', '#pp-ph-success-dialog')
                root.locator('#pp-ph-success-done').click()
                self.take(section, 'step4')
            finally:
                self.route_state['mock'] = False
        else:
            self.take(section, 'default')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:8001')
    parser.add_argument('--profile', action='append', choices=PROFILES)
    parser.add_argument('--theme', action='append', choices=THEMES)
    parser.add_argument('--section', action='append', choices=SECTIONS+['site-header'])
    parser.add_argument('--viewport', help='Custom CSS viewport WIDTHxHEIGHT; requires exactly one --section')
    parser.add_argument('--chromium-path', help='Optional installed Chromium executable for QA')
    args = parser.parse_args()
    custom = None
    if args.viewport:
        if not re.fullmatch(r'[1-9][0-9]{2,3}x[1-9][0-9]{2,3}', args.viewport) or len(args.section or []) != 1:
            raise SystemExit('Custom viewport requires WIDTHxHEIGHT and exactly one --section.')
        w, h = map(int, args.viewport.split('x'))
        if not (320 <= w <= 4096 and 300 <= h <= 2160):
            raise SystemExit('Viewport outside supported range.')
        profile = 'mobile' if w < 768 else 'tablet' if w < 1024 else 'desktop'
        if args.profile and args.profile != [profile]:
            raise SystemExit('Profile must match the requested viewport bucket.')
        PROFILES[profile] = (w, h, profile != 'desktop')
        args.profile = [profile]
        custom = {'size': args.viewport, 'profile': profile, 'section': args.section[0]}
    origin = local_origin(args.url)
    if git('status', '--porcelain', '--untracked-files=no'):
        raise SystemExit('Commit or restore tracked changes before capturing versioned references.')
    commit = git('rev-parse', 'HEAD')
    layout, observe, collector_hash = tracking_contract()
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    output = ROOT / 'tests/artifacts/heatmap-snapshots' / layout / commit[:12] / stamp
    output.mkdir(parents=True, exist_ok=False)
    manifest = {'schema': 1, 'layout_version': layout, 'git_commit': commit, 'collector_sha256': collector_hash, 'created_utc': stamp, 'complete': False, 'capture_mode': 'reference-only', 'requested_profiles': list(dict.fromkeys(args.profile or PROFILES)), 'requested_themes': list(dict.fromkeys(args.theme or THEMES)), 'requested_sections': list(dict.fromkeys(args.section or SECTIONS)), 'profiles': {}, 'snapshots': [], 'errors': [], 'notes': ['Decorative motion disabled. Synthetic inquiry fixture; no server write.']}
    if custom:
        manifest['custom_viewport'] = custom
    def save():
        temp = output / 'manifest.tmp'
        temp.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
        temp.replace(output / 'manifest.json')
    save()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True, **({'executable_path': args.chromium_path} if args.chromium_path else {}))
            manifest['chromium'] = browser.version
            for profile in dict.fromkeys(args.profile or PROFILES):
                w, h, touch = PROFILES[profile]
                manifest['profiles'][profile] = {'width': w, 'height': h, 'touch': touch, 'device_scale_factor': 1}
                for theme in dict.fromkeys(args.theme or THEMES):
                    context = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=touch, has_touch=touch, color_scheme=theme, reduced_motion='no-preference', service_workers='block')
                    state = {'mock': False, 'mocked': 0}
                    install_network_guard(context, origin, state)
                    context.add_init_script(f"if(location.origin==={json.dumps(origin)}){{localStorage.setItem('pp-theme','{theme}');localStorage.setItem('pp-motion','off');}}")
                    page = context.new_page()
                    page.on('pageerror', lambda error: manifest['errors'].append({'profile': profile, 'theme': theme, 'error': str(error)}))
                    try:
                        for asset in ('assets/js/analytics.js', 'assets/js/main.js', 'assets/css/main.css', 'assets/js/project-handoff.js'):
                            response = context.request.get(origin + '/' + asset, max_redirects=0)
                            if not response.ok or digest(response.body()) != digest((ROOT / asset).read_bytes()):
                                raise RuntimeError('Local server does not match checkout: ' + asset)
                        response = page.goto(origin + '/', wait_until='load', timeout=90000)
                        if not response or not response.ok:
                            raise RuntimeError('Landing failed to load')
                        page.wait_for_function("window.__PP_HERO__ && document.querySelector('#project-handoff')?.hasAttribute('data-ph-ready') && document.documentElement.dataset.theme==='" + theme + "'", timeout=30000)
                        page.evaluate('()=>window.__PP_BOOT_SCROLL__?.release()')
                        capture = Capture(page, profile, theme, output, manifest, observe, state)
                        for section in dict.fromkeys(args.section or SECTIONS):
                            try:
                                capture.run_section(section)
                            except Exception as error:
                                manifest['errors'].append({'profile': profile, 'theme': theme, 'section': section, 'error': str(error)})
                                print('FAILED', profile, theme, section, str(error), flush=True)
                            finally:
                                save()
                    except Exception as error:
                        manifest['errors'].append({'profile': profile, 'theme': theme, 'error': str(error)})
                    finally:
                        context.close()
                        save()
            browser.close()
        manifest['complete'] = not manifest['errors'] and bool(manifest['snapshots'])
    finally:
        save()
        print(f"Manifest: {output / 'manifest.json'}\nImages: {len(manifest['snapshots'])} | Errors: {len(manifest['errors'])}", flush=True)
    if not manifest['complete']:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
