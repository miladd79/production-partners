"""Exercise the real PHP landing page at both large tablet breakpoints."""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright


def verify(browser, url, width, height, touch, output):
    page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=touch, is_mobile=touch)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url, wait_until='domcontentloaded')
    page.wait_for_function('window.__PP_HERO__ && document.querySelector(".wp-tabs").hasAttribute("aria-orientation")')
    assert page.evaluate('matchMedia("(pointer:coarse)").matches') == touch
    assert page.evaluate('__PP_HERO__.panelAxis') == ('rows' if touch else 'columns')
    menu = page.locator('.menu-toggle')
    contact = page.locator('.header-cta--desktop')
    assert menu.is_visible() == touch and contact.is_visible() != touch
    if touch:
        menu.tap()
        assert page.locator('.header-cta--menu').is_visible()
        page.keyboard.press('Escape')
        assert menu.get_attribute('aria-expanded') == 'false'
        menu.tap()
        page.set_viewport_size({'width': 1400, 'height': height})
        page.wait_for_function("document.querySelector('.menu-toggle').getAttribute('aria-expanded')==='false'")
        assert contact.is_visible()
        page.set_viewport_size({'width': width, 'height': height})
        page.wait_for_function('window.__PP_HERO__.panelAxis === "rows"')
    tabs = page.locator('.wp-tabs')
    assert tabs.get_attribute('aria-orientation') == ('horizontal' if touch else 'vertical')
    assert tabs.evaluate('el=>getComputedStyle(el).display') == ('flex' if touch else 'grid')
    page.locator('[data-wp-tab]').first.focus()
    page.keyboard.press('ArrowRight' if touch else 'ArrowDown')
    assert page.locator('[data-wp-tab]').nth(1).evaluate('el=>document.activeElement===el')
    page.keyboard.press('Enter')
    assert page.locator('[data-wp-tab]').nth(1).get_attribute('aria-selected') == 'true'
    page.evaluate('__PP_HERO__.goToWork(false)')
    page.locator('.project-card.is-ready').first.click()
    tags = page.locator('.portfolio-tags')
    tags.wait_for()
    if touch:
        # Real tags can fit at larger widths. Add test-only content to exercise overflow.
        tags.evaluate('el=>{for(let i=0;i<20;i++)el.append(el.firstElementChild.cloneNode(true))}')
        info = tags.evaluate('''el => ({
          flex:getComputedStyle(el).flexWrap, scrollbar:getComputedStyle(el).scrollbarWidth,
          overflow:el.scrollWidth-el.clientWidth, wrap:getComputedStyle(el.firstChild).whiteSpace,
          shrink:getComputedStyle(el.firstChild).flexShrink,
          dialog:el.closest('dialog').scrollWidth-el.closest('dialog').clientWidth,
          page:document.documentElement.scrollWidth-document.documentElement.clientWidth
        })''')
        assert info['flex'] == 'nowrap' and info['scrollbar'] == 'none' and info['overflow'] > 0, info
        assert info['wrap'] == 'nowrap' and info['shrink'] == '0' and max(info['dialog'],info['page']) <= 1, info
        cdp = page.context.new_cdp_session(page)
        tags.scroll_into_view_if_needed()
        box = tags.bounding_box()
        x, y = box['x'] + box['width'] * .7, box['y'] + box['height']/2
        for i in range(8):
            cdp.send('Input.dispatchTouchEvent', {'type':'touchStart' if i==0 else 'touchMove',
                     'touchPoints':[{'x':x-i*15,'y':y}]})
        cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
        page.wait_for_function('document.querySelector(".portfolio-tags").scrollLeft>0')
    else:
        assert tags.evaluate('el=>getComputedStyle(el).flexWrap') == 'wrap'
    if output:
        page.screenshot(path=output/f'tablet-{width}-{height}-{touch}.png', animations='disabled')
    page.keyboard.press('Escape')
    page.wait_for_function('!document.querySelector("#project-dialog").open')
    assert not errors, errors
    page.close()
    print(f'PASS {width}×{height} touch={touch}', flush=True)


if __name__ == '__main__':
    evidence = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    with sync_playwright() as playwright:
        chrome = playwright.chromium.launch(channel='chrome')
        for w, h in ((1194, 834), (1366, 1024)):
            for has_touch in (True, False):
                verify(chrome, sys.argv[1], w, h, has_touch, evidence)
        chrome.close()
