"""Exercise the PHP landing page, real mouse and touch events, and repeated dialog cycles."""
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright


CASES = [
    (2560,1440,False), (1920,1080,False), (1920,842,False), (1536,705,False),
    (1440,900,False), (1366,768,False), (1366,625,False), (1280,720,False), (1280,550,False),
    (1366,1024,True), (1194,834,True), (1024,768,True), (834,1194,True), (768,1024,True),
    (430,932,True), (390,844,True), (375,812,True), (360,800,True), (320,568,True),
    (844,390,True), (932,430,True),
]


def navigate(page, url):
    page.goto(url, wait_until='domcontentloaded')
    page.wait_for_function("window.__PP_HERO__ && document.querySelector('.wp').hasAttribute('data-wp-ready') && !document.querySelector('.theme-toggle').disabled")


def matrix(browser, url, results):
    for width, height, touch in CASES:
        page = browser.new_page(viewport={'width':width,'height':height}, has_touch=touch, is_mobile=touch)
        page.route('**/*.mp4', lambda route: route.abort())
        navigate(page, url)
        page.evaluate('document.fonts.ready.then(() => true)')
        page.wait_for_timeout(180)
        values = page.evaluate('''() => {
          const h = __PP_HERO__, header = document.querySelector('#site-header');
          const rect = el => {const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
          const root = document.documentElement;
          return {mode:h.mode, axis:h.panelAxis, overflow:root.scrollWidth-root.clientWidth,
            header:rect(header), mobileMenu:getComputedStyle(header.querySelector('.menu-toggle')).display !== 'none',
            compactTabs:matchMedia('(max-width:1024px)').matches, layout:[root.clientWidth,root.clientHeight]};
        }''')
        assert values['overflow'] <= 1, values
        if values['mode'] != 'static':
            assert values['axis'] == ('rows' if width <= 1024 or touch and width <= 1366 else 'columns'), values
        page.locator('.theme-toggle').click()
        assert page.evaluate("document.documentElement.dataset.theme === 'dark'")
        assert page.locator('#site-header').bounding_box()['height'] == values['header'][3]
        page.evaluate('__PP_HERO__.goToWork(false)')
        if values['mode'] != 'static':
            assert page.locator('.project-card.is-ready').count() == 5
        card = page.locator('.project-card').first
        card.click()
        dialog = page.locator('#project-dialog')
        dialog.wait_for(state='visible')
        assert dialog.evaluate('el=>el.getBoundingClientRect().width<=innerWidth+1')
        page.keyboard.press('Escape')
        dialog.wait_for(state='hidden')
        assert page.evaluate("!document.documentElement.hasAttribute('data-portfolio-open')")
        results.append({'width':width,'height':height,'touch':touch,**values})
        print('Layout and dialog', width, height, values['mode'], values['axis'], flush=True)
        page.close()


def gesture(page, cdp, direction, touch, amount=110):
    if not touch:
        size = page.viewport_size
        page.mouse.move(size['width']*.5,size['height']*.65)
        page.mouse.wheel(0, direction * amount)
        return
    x, y = page.viewport_size['width'] * .5, page.viewport_size['height'] * .66
    def send(kind, points):
        cdp.send('Input.dispatchTouchEvent', {'type':kind,'touchPoints':points})
    send('touchStart', [{'x':x,'y':y}])
    for step in range(1,9):
        send('touchMove', [{'x':x,'y':y-direction*8*step}])
    send('touchEnd', [])


def interactions(browser, url, touch, viewport):
    page = browser.new_page(viewport=viewport, has_touch=touch, is_mobile=touch)
    cdp = page.context.new_cdp_session(page)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    navigate(page, url)
    page.wait_for_function('__PP_HERO__.video.surfaceReady', timeout=15000)
    assert page.locator('video').count() == 1
    assert not page.evaluate('__PP_HERO__.livePanels.running')
    nudge = page.locator('.scroll-link-icon')
    assert nudge.evaluate('el=>getComputedStyle(el).animationPlayState') == 'running'
    assert page.evaluate("document.querySelector('video').currentSrc.includes('mobile')") == (viewport['width'] <= 800)
    def at(progress):
        page.wait_for_function('(p)=>Math.abs(__PP_HERO__.progress-p)<.004 && !__PP_HERO__.stageScroll.getDiagnostics().running', arg=progress, timeout=8000)
    def move(direction, amount=110):
        gesture(page, cdp, direction, touch, amount)
    def wait():
        page.wait_for_timeout(320)
    move(1)
    at(.4)
    assert nudge.evaluate('el=>getComputedStyle(el).animationPlayState') == 'paused'
    page.wait_for_function('__PP_HERO__.livePanels.running && __PP_HERO__.livePanels.canvases.every(x=>!x.hidden)')
    assert page.evaluate('__PP_HERO__.livePanels.getDiagnostics().axis') == ('rows' if touch else 'columns')
    page.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))")
    assert page.evaluate("document.querySelector('video').paused && !__PP_HERO__.livePanels.running")
    page.evaluate("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_function('__PP_HERO__.livePanels.running')
    wait()
    if not touch:
        # High-resolution wheel deltas contribute fractionally and stay in the manual band.
        for delta in (2, 4, 8, 16, 30):
            move(1, delta)
        assert .4 < page.evaluate('__PP_HERO__.progress') < .736
        for _ in range(4):
            move(1)
        at(.736)
        wait()
    move(1)
    at(1)
    assert page.evaluate("document.querySelector('video').paused && !__PP_HERO__.livePanels.running")
    wait()
    move(1)
    page.wait_for_function('scrollY > __PP_HERO__.distance + __PP_HERO__.galleryOverlap - 3 && !__PP_HERO__.stageScroll.getDiagnostics().running')
    wait()
    if not touch:
        move(-1, 2000)
        move(-1, 600)
        at(1)
        wait()
    else:
        # Touch momentum crossing into the gallery is exercised in the isolated return suite.
        page.evaluate('__PP_HERO__.goToWork(false)')
    move(-1)
    at(.736)
    wait()
    move(-1)
    if not touch:
        move(1, 40)
        move(-1, 30)
    at(0)
    assert nudge.evaluate('el=>getComputedStyle(el).animationPlayState') == 'running'
    page.wait_for_function("!document.querySelector('video').paused && !__PP_HERO__.livePanels.running")
    page.locator('.hero-actions a[href="#selected-work"]').focus()
    page.keyboard.press('Enter')
    at(1)
    card = page.locator('.project-card.is-ready').first
    dialog = page.locator('#project-dialog')
    original = page.evaluate('scrollY')
    def counts():
        cdp.send('HeapProfiler.collectGarbage')
        return {**cdp.send('Memory.getDOMCounters'), **cdp.send('Runtime.getHeapUsage')}
    heap = [counts()]
    for _ in range(20):
        card.click()
        dialog.wait_for(state='visible')
        assert page.evaluate("document.activeElement.matches('.dialog-close')")
        page.mouse.wheel(0, 300)
        assert page.evaluate('scrollY') == original
        page.keyboard.press('Escape')
        dialog.wait_for(state='hidden')
        page.wait_for_function("document.activeElement.matches('.project-card') && !document.querySelector('.portfolio-ghost')")
        assert abs(page.evaluate('scrollY') - original) <= 1
    heap.append(counts())
    card.click()
    page.set_viewport_size({'width':viewport['height'],'height':viewport['width']})
    dialog.wait_for(state='visible')
    page.keyboard.press('Escape')
    dialog.wait_for(state='hidden')
    page.wait_for_function("document.activeElement.matches('.project-card')")
    assert not errors, errors
    page.close()
    print('Stage sequence, input, navigation, 20 dialog cycles and resize', viewport, flush=True)
    return heap


def fallback(browser, url):
    for no_script in (False, True):
        page = browser.new_page(java_script_enabled=not no_script, reduced_motion='reduce')
        if no_script:
            page.goto(url)
        else:
            navigate(page, url)
            assert page.evaluate("!__PP_HERO__.motion && !document.querySelector('video').currentSrc")
        for selector in ('h1', '#bd-title', '#wp-title', '.wp-metrics', '.wp-tabs'):
            assert page.locator(selector).is_visible()
        assert not page.locator('.kt-pending').count()
        page.close()


def slider_interruption(browser, url):
    page = browser.new_page(viewport={'width':1440,'height':900})
    page.route('**/*.mp4', lambda route: route.abort())
    navigate(page, url)
    page.locator('.bd-photo-frame').first.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
    page.mouse.move(0,0)
    page.wait_for_function("document.querySelector('.bd [data-bd-slider]').dataset.slideState === 'transition'", timeout=15000)
    was_transitioning = page.locator('.bd [data-slide-index="3"]').evaluate('''button=>{
      const inFlight=button.closest('[data-bd-slider]').dataset.slideState==='transition';
      button.click(); return inFlight;
    }''')
    assert was_transitioning
    page.wait_for_function("document.querySelector('.bd [data-bd-slider]').dataset.slideCurrent === '3'", timeout=5000)
    page.close()
    print('Slider accepts dot navigation during an autoplay crossfade', flush=True)


if __name__ == '__main__':
    url, output = sys.argv[1], Path(sys.argv[2])
    results = {'matrix':[], 'heap':{}}
    with sync_playwright() as playwright:
        chrome = os.getenv('CHROMIUM_EXECUTABLE')
        browser = playwright.chromium.launch(**({'executable_path':chrome} if chrome else {'channel':'chrome'}))
        slider_interruption(browser,url)
        if '--slider-only' in sys.argv:
            browser.close()
            sys.exit(0)
        matrix(browser,url,results['matrix'])
        output.write_text(json.dumps(results,indent=2),encoding='utf-8')
        for touch, viewport in [(False,{'width':1440,'height':900}), (True,{'width':390,'height':844}), (True,{'width':1194,'height':834})]:
            results['heap'][f"{viewport['width']}x{viewport['height']}"] = interactions(browser,url,touch,viewport)
            output.write_text(json.dumps(results,indent=2),encoding='utf-8')
        fallback(browser,url)
        print('JS disabled and reduced motion', flush=True)
        browser.close()
