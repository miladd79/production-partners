"""Profile the real PHP page in Chrome. Outputs JSON and comparison PNGs outside the site."""
import argparse
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


INIT = """() => {
  window.samples = {lcp: 0, shifts: [], tasks: [], events: []};
  for (const [type, record] of Object.entries({
    'largest-contentful-paint': e => samples.lcp = e.startTime,
    'layout-shift': e => {if (!e.hadRecentInput) samples.shifts.push([e.startTime,e.value]);},
    'longtask': e => samples.tasks.push([e.startTime,e.duration]),
    'event': e => samples.events.push([e.name,e.duration])
  })) new PerformanceObserver(list => list.getEntries().forEach(record))
    .observe({type,buffered:true,durationThreshold:16});
  window.frameTimes = [];
  const tick = time => {frameTimes.push(time);requestAnimationFrame(tick);};
  requestAnimationFrame(tick);
}"""

STATE = """() => {
  const h = window.__PP_HERO__, v = document.querySelector('video');
  const q = v?.getVideoPlaybackQuality();
  return {progress:h.progress,y:scrollY,draws:h.livePanels?.drawCount ?? 0,
    allocations:h.livePanels?.resizeCount ?? 0,total:q?.totalVideoFrames ?? 0,dropped:q?.droppedVideoFrames ?? 0};
}"""


def metrics(cdp):
    return {m['name']: m['value'] for m in cdp.send('Performance.getMetrics')['metrics']}


def profile(browser, url, width, height, touch):
    context = browser.new_context(viewport={'width': width, 'height': height}, has_touch=touch, is_mobile=touch)
    context.add_init_script(f'({INIT})()')
    page = context.new_page()
    cdp = context.new_cdp_session(page)
    cdp.send('Performance.enable')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('requestfailed', lambda request: errors.append(f'{request.url}: {request.failure}'))
    page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
    initial = metrics(cdp)
    page.goto(url, wait_until='domcontentloaded')
    try:
        page.wait_for_function('window.__PP_HERO__?.motion', timeout=12000)
    except Exception:
        print('Page startup failed', page.url, page.evaluate('''() => ({title:document.title,
          state:window.__PP_HERO__?.getDiagnostics(), resources:performance.getEntriesByType('resource').map(e=>e.name)})'''), errors, flush=True)
        context.close()
        raise
    page.wait_for_function('window.__PP_HERO__.video.surfaceReady', timeout=15000)
    page.wait_for_timeout(750)
    load = metrics(cdp)
    network = page.evaluate('''() => {
      const entries = performance.getEntriesByType('resource');
      const nav = performance.getEntriesByType('navigation')[0];
      const first = performance.getEntriesByName('first-contentful-paint')[0];
      return {fcp:first?.startTime, lcp:samples.lcp, navBytes:nav.encodedBodySize,
        resourceCount:entries.length, transfer:entries.reduce((s,e)=>s+e.transferSize,nav.transferSize),
        urls:entries.map(e=>[new URL(e.name).pathname,e.transferSize]),
        tasks:samples.tasks, shifts:samples.shifts};
    }''')
    parts = {}

    def sample(name, action):
        before = metrics(cdp)
        state = page.evaluate(STATE)
        time = page.evaluate('performance.now()')
        action()
        after = metrics(cdp)
        end = page.evaluate(STATE)
        events = page.evaluate('''t=>({frames:frameTimes.filter(n=>n>=t), tasks:samples.tasks.filter(e=>e[0]>=t)})''', time)
        parts[name] = {'metrics': diff_metrics(before, after), 'from': state, 'to': end,
                       'intervals': [b-a for a, b in zip(events['frames'], events['frames'][1:])], 'tasks': events['tasks']}

    def wait_at(p):
        page.wait_for_function('''p => {
          const hero = __PP_HERO__;
          if (hero.stageScroll.getDiagnostics().running) return false;
          if (p === 1) return hero.progress >= .999 && Math.abs(hero.track.getBoundingClientRect().top + hero.distance) <= 1;
          return Math.abs(hero.progress-p) < .004;
        }''', arg=p, timeout=7000)

    def swipe(direction):
        if not touch:
            page.mouse.move(width * .5, height * .65)
            page.mouse.wheel(0, 110 * direction)
            return
        x, y = width * .5, height * .66
        def send(kind, pts):
            cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': pts})
        send('touchStart', [{'x': x, 'y': y}])
        for i in range(1, 9):
            send('touchMove', [{'x': x, 'y': y - direction * 10 * i}])
        send('touchEnd', [])

    def settle(p):
        swipe(1)
        wait_at(p)

    def manual():
        for _ in range(5):
            swipe(1)
            page.wait_for_timeout(100)

    def scroll_to(selector):
        page.locator(selector).first.evaluate("el=>scrollTo({top:scrollY+el.getBoundingClientRect().top-120,behavior:'instant'})")

    sample('fullscreen', lambda: page.wait_for_timeout(750))
    sample('split', lambda: settle(.4))
    page.wait_for_timeout(300)
    sample('liveCards', lambda: page.wait_for_timeout(750))
    if not touch:
        sample('rotation', manual)
        page.wait_for_timeout(300)
    sample('gallery', lambda: settle(1))
    card = page.locator('.project-card.is-ready').first
    dialog = page.locator('#project-dialog')

    def modal():
        rect = card.bounding_box()
        x, y = rect['x'] + rect['width']/2, rect['y'] + rect['height']/2
        assert card.evaluate('(el, [x,y]) => el.contains(document.elementFromPoint(x,y))', [x,y]), page.evaluate(STATE)
        page.mouse.click(x, y)
        dialog.wait_for(state='visible')
        page.wait_for_timeout(600)
        page.keyboard.press('Escape')
        dialog.wait_for(state='hidden')

    sample('modal', modal)
    page.wait_for_timeout(300)
    sample('reverse', lambda: (swipe(-1), wait_at(.736)))
    page.evaluate('__PP_HERO__.goToWork(false)')
    wait_at(1)
    page.wait_for_timeout(300)

    def layered():
        swipe(1)
        page.wait_for_function("scrollY > __PP_HERO__.distance + __PP_HERO__.galleryOverlap - 3 && !__PP_HERO__.stageScroll.getDiagnostics().running")

    sample('layered', layered)
    sample('slider', lambda: (scroll_to('.bd-media'), page.mouse.move(0, 0), page.wait_for_timeout(5500)))
    sample('kpi', lambda: (scroll_to('.wp-metrics'), page.wait_for_timeout(2400)))
    sample('theme', lambda: (page.locator('.theme-toggle').click(), page.wait_for_timeout(400)))
    sample('pageScroll', lambda: (page.evaluate("scrollTo({top:document.body.scrollHeight,behavior:'smooth'})"), page.wait_for_timeout(1100)))
    result = {'network': network, 'loading': diff_metrics(initial, load), 'parts': parts,
              'events': page.evaluate('samples.events'), 'errors': errors}
    context.close()
    return result


def diff_metrics(before, after):
    cumulative = ('TaskDuration', 'ScriptDuration', 'RecalcStyleDuration', 'LayoutDuration',
                  'LayoutCount', 'RecalcStyleCount', 'DevToolsCommandDuration')
    result = {name: after.get(name, 0) - before.get(name, 0) for name in cumulative}
    result.update({name: after.get(name) for name in ('JSHeapUsedSize', 'Nodes')})
    return result


def screenshots(browser, url, output):
    for width, height, touch in ((1440, 900, False), (390, 844, True), (1194, 834, True), (1280, 550, False)):
        for theme in ('light', 'dark'):
            page = browser.new_page(viewport={'width':width, 'height':height}, has_touch=touch, is_mobile=touch)
            page.add_init_script(f"localStorage.setItem('pp-theme','{theme}')")
            page.route('**/*.mp4', lambda route: route.abort())
            page.goto(url)
            page.wait_for_function('window.__PP_HERO__')
            page.evaluate('document.fonts.ready.then(() => true)')
            page.locator('.bd [data-bd-slider]').evaluate("el=>el.dispatchEvent(new FocusEvent('focusin'))")
            page.add_style_tag(content='.bd-reflection,.wp-metric-motion {animation-play-state:paused!important}')
            prefix = f'{width}x{height}-{theme}'
            def capture(name):
                page.mouse.move(0, 0)
                page.wait_for_timeout(180 if name != 'kpi' else 2300)
                page.screenshot(path=output / f'{prefix}-{name}.png', animations='disabled')
            capture('hero')
            if page.evaluate('__PP_HERO__.motion'):
                page.evaluate('scrollTo(0,Math.floor(__PP_HERO__.distance*.4))')
                capture('split')
                page.evaluate('__PP_HERO__.goToWork(false)')
                capture('gallery')
            for name, sel in [('beyond','#beyond-design'), ('partnership','.bd-partner'),
                              ('kpi','.wp-metrics'), ('capabilities','.wp-tabs'), ('footer','.site-footer')]:
                target = page.locator(sel).first
                if target.count():
                    target.evaluate("el=>scrollTo(0,scrollY+el.getBoundingClientRect().top-105)")
                    capture(name)
            page.evaluate('__PP_HERO__.goToWork(false)')
            page.locator('.project-card').first.click()
            page.wait_for_function("""() => {
              const dialog=document.querySelector('#project-dialog');
              return dialog.open && !dialog.hasAttribute('data-opening') &&
                !dialog.getAnimations({subtree:true}).some(a=>a.playState==='running');
            }""")
            capture('dialog')
            page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('output', type=Path)
    parser.add_argument('--runs', type=int, default=3)
    parser.add_argument('--screenshots', action='store_true')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    executable = os.getenv('CHROMIUM_EXECUTABLE')
    options = {'executable_path':executable} if executable else {'channel':'chrome'}
    with sync_playwright() as playwright:
        if args.runs:
            records = []
            for case in [(1440,900,False), (390,844,True)]:
                for run in range(args.runs):
                    browser = playwright.chromium.launch(**options)
                    try:
                        records.append({'case':case, 'run':run+1, **profile(browser,args.url,*case)})
                    finally:
                        browser.close()
                    (args.output / 'performance.json').write_text(json.dumps(records,indent=2), encoding='utf-8')
                    print('Profile complete', case, run+1, flush=True)
        if args.screenshots:
            browser = playwright.chromium.launch(**options)
            screenshots(browser,args.url,args.output)
            browser.close()


if __name__ == '__main__':
    main()
