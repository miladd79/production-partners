"""Hybrid scroll regression against the PHP-served app; BASE_URL / CHROMIUM_EXECUTABLE optional."""
import os
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE_URL', 'http://127.0.0.1:8765')


def run():
    with sync_playwright() as p:
        options = {'args': ['--no-sandbox', '--autoplay-policy=no-user-gesture-required']}
        executable = os.environ.get('CHROMIUM_EXECUTABLE')
        if executable:
            options['executable_path'] = executable
        else:
            options['channel'] = 'chrome'
        browser = p.chromium.launch(**options)
        page = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='no-preference')
        page.goto(BASE, wait_until='domcontentloaded')
        page.wait_for_function('() => window.__PP_HERO__?.stageScroll?.getDiagnostics().enabled')
        page.evaluate('document.fonts.ready.then(() => true)')
        page.mouse.move(500, 300)

        def state():
            return page.evaluate('''() => { const h = window.__PP_HERO__; return {
                p:h.progress, running:h.stageScroll.getDiagnostics().running,
                angles:h._cardAngles, y:scrollY, videoTime:h.videoEl?.currentTime,
                videoReady: h.video?.frameReady, livePanels:h.livePanels?.running,
                visibleFaces:h._visibleVideoFaces, videoPaused:h.videoEl?.paused
            }; }''')

        def wheel(delta):
            page.mouse.wheel(0, delta)
            page.wait_for_timeout(45)

        def at(progress):
            page.wait_for_function('''p => {
                const h = window.__PP_HERO__;
                if (p === 1 && Math.abs(scrollY-Math.ceil(h.distance))>1) return false;
                return !h.stageScroll.getDiagnostics().running && Math.abs(h.progress-p)<.003;
            }''', arg=progress, timeout=12000)

        def fresh():
            page.wait_for_timeout(350)

        def auto(delta, progress):
            fresh()
            wheel(delta)
            at(progress)

        wheel(5000)
        # Longer than 1650ms: the momentum tail must not begin manual rotation.
        for _ in range(45):
            wheel(5000)
        at(.4)
        initial = state()
        assert max(initial['angles']) < 1, initial
        fresh()
        wheel(90)
        first = state()
        assert .4 < first['p'] < .736 and not first['running'], first
        assert first['angles'][0] > 0 and first['angles'][0] >= first['angles'][3], first
        page.wait_for_timeout(1100)
        still = state()
        assert abs(still['p'] - first['p']) < .001 and all(abs(a-b)<.1 for a,b in zip(still['angles'], first['angles'])), (first, still)
        # Video-clock check only. tests/video-hero.py independently validates actual visible pixels.
        if first['videoReady'] and first['livePanels'] and first['visibleFaces'] and not first['videoPaused']:
            assert (still['videoTime'] - first['videoTime']) > .1 or still['videoTime'] < first['videoTime'], (first, still)
        wheel(-45)
        at(0)
        auto(120, .4)
        fresh()
        wheel(5000)
        assert state()['p'] < .736, 'one wheel impulse skipped the manual stage'
        for _ in range(22):
            wheel(5000)
        at(.736)
        assert min(state()['angles']) >= 179.5, state()
        page.wait_for_timeout(180)
        at(.736)
        auto(5000, 1)
        y = state()['y']
        fresh(); wheel(500)
        page.wait_for_timeout(300)
        assert state()['y'] > y, 'native scroll after gallery did not release'
        page.wait_for_function('!__PP_HERO__.stageScroll.getDiagnostics().running && scrollY >= Math.ceil(__PP_HERO__.distance) + __PP_HERO__.galleryOverlap - 1')
        auto(-5000, 1)
        auto(-5000, .736)
        auto(-90, 0)
        auto(120, .4)
        auto(-90, 0)
        # Direct navigation and reload remain independent of scroll gating.
        page.locator('#site-nav a[href="#selected-work"]').click()
        at(1)
        assert page.evaluate('location.hash') == '#selected-work'
        page.reload(wait_until='domcontentloaded')
        page.wait_for_function('() => window.__PP_HERO__?.stageScroll')
        at(0)
        assert not page.evaluate('location.hash')
        page.emulate_media(reduced_motion='reduce')
        page.wait_for_function('() => !window.__PP_HERO__.motion')
        wheel(500)
        page.wait_for_timeout(400)
        assert page.evaluate('scrollY') > 0
        assert not page.evaluate('window.__PP_HERO__.stageScroll.getDiagnostics().enabled')
        browser.close()
        print('Hybrid scroll browser regression passed')

if __name__ == '__main__':
    run()
