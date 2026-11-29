"""Verify local-only debug activation and export using the PHP-rendered site."""
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from playwright.sync_api import sync_playwright


def run(browser, url, output):
    # The request stays on loopback. An unrelated Host must not receive inspector markup.
    with urlopen(Request(url + '?debug=1&perf=1', headers={'Host': 'production.example'})) as response:
        assert b'data-performance-debug=' not in response.read()
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    errors, resources = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda request: resources.append(request.url))
    for suffix in ('', '?perf=1', '?debug=1'):
        page.goto(url + suffix, wait_until='domcontentloaded')
        page.wait_for_function('window.__PP_HERO__')
        if suffix == '?debug=1':
            page.locator('#pp-debug-overlay').wait_for()
        assert not any('/performance-' in name for name in resources), resources
        assert page.get_by_role('complementary', name='Performance Inspector').count() == 0

    page.goto(url + '?debug=1&perf=1', wait_until='domcontentloaded')
    inspector = page.get_by_role('complementary', name='Performance Inspector')
    inspector.wait_for()
    page.wait_for_function('__PP_HERO__.video.surfaceReady', timeout=15000)
    assert any('/performance-monitor.js' in name for name in resources)

    def export():
        with page.expect_download() as ticket:
            inspector.get_by_role('button', name='Export JSON').click()
        return json.loads(Path(ticket.value.path()).read_text(encoding='utf-8'))

    page.wait_for_function("document.querySelector('#pp-debug-overlay pre').textContent.includes('fullscreen ·')")
    page.mouse.move(720, 400)
    page.mouse.wheel(0, 110)
    page.wait_for_function('Math.abs(__PP_HERO__.progress-.4)<.003 && __PP_HERO__.stageScroll.target===null')
    page.wait_for_function("document.querySelector('#pp-debug-overlay pre').textContent.includes('cards-idle ·')")
    page.evaluate('__PP_HERO__.goToWork(false)')
    page.locator('.project-card.is-ready').first.click()
    page.wait_for_function("document.querySelector('#project-dialog').open && !document.querySelector('#project-dialog').hasAttribute('data-opening')")
    page.keyboard.press('Escape')
    page.wait_for_function("!document.querySelector('#project-dialog').open && document.activeElement.matches('.project-card')")
    data = export()
    for stage in ('fullscreen', 'split', 'cards-idle', 'portfolio-opening', 'portfolio-closing'):
        assert data['summaries'][stage]['frames']['samples'] > 0, (stage, data)
    assert max(data['canvas']['master'].values()) <= 1920
    assert data['video']['presentedEstimate'] == data['video']['total'] - data['video']['dropped']
    page.locator('.wp-metrics').evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
    page.wait_for_function("document.querySelector('#pp-debug-overlay pre').textContent.includes('kpi ·')")
    page.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))")
    a = export()
    page.wait_for_timeout(450)
    b = export()
    assert a['hidden'] and not a['sampling'] and b['callbackCount'] == a['callbackCount']
    page.evaluate("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))")
    inspector.get_by_role('button', name='Pause').click()
    assert not export()['enabled']
    inspector.get_by_role('button', name='Reset').click()
    assert export()['history'] == []
    inspector.get_by_role('button', name='Resume').click()
    page.set_viewport_size({'width': 390, 'height': 844})
    page.wait_for_function('__PP_HERO__.panelAxis === "rows"')
    page.evaluate('scrollTo(0,0);__PP_HERO__.goToWork(false);scrollTo(0,0)')
    page.wait_for_function('__PP_HERO__.progress < .004')
    page.emulate_media(reduced_motion='reduce')
    try:
        page.wait_for_function('!__PP_HERO__.motion', timeout=8000)
    except Exception as error:
        raise AssertionError(page.evaluate('''() => ({
          hidden:document.hidden, reduced:__PP_HERO__.reduce.matches,
          refreshing:__PP_HERO__._refreshing, progress:__PP_HERO__.progress,
          portfolio:document.documentElement.hasAttribute('data-portfolio-open')
        })'''), errors) from error
    assert export()['hero']['reducedMotion']
    assert not errors, errors
    assert all(urlsplit(r).netloc == urlsplit(url).netloc or r.startswith(('data:', 'blob:')) for r in resources), resources
    if output:
        output.write_text(json.dumps(data, indent=2), encoding='utf-8')
        page.screenshot(path=output.with_suffix('.png'))
    page.close()
    print('PASS inspector gating, real video and canvases, modal, visibility, resize, navigation and JSON export')


if __name__ == '__main__':
    with sync_playwright() as playwright:
        chrome = playwright.chromium.launch(channel='chrome')
        run(chrome, sys.argv[1], Path(sys.argv[2]) if len(sys.argv) > 2 else None)
        chrome.close()
