"""Isolated browser QA for Phase 07.1. Requires PHP and Python Playwright/Chromium."""
from pathlib import Path
import subprocess, shutil, os
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
def fixture():
    markup = subprocess.check_output(['php','-r', "function e($v){return htmlspecialchars((string)$v, ENT_QUOTES, 'UTF-8');} $site=require 'config/site.php'; require 'components/icons.php'; require 'components/partnership.php';"], cwd=ROOT,text=True)
    styles = '\n'.join((ROOT/p).read_text(encoding='utf-8') for p in ['assets/css/main.css','assets/css/design-tokens.css','assets/css/layout-system.css','assets/css/partnership.css','assets/css/brand-logo.css'])
    script = (ROOT/'assets/js/partnership.js').read_text(encoding='utf-8')
    return '<!doctype html><html data-theme="light" data-motion="on"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+styles+'</style><body>'+markup+'<div style="height:120vh"></div><dialog>Fixture</dialog><script type="module">'+script+'</script></body></html>'
def main():
    html=fixture()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or shutil.which('chromium') or None,args=['--no-sandbox'])
        for width in [320,390,600,768,1024,1440,1920]:
            page=browser.new_page(viewport={'width':width,'height':900},reduced_motion='reduce')
            errors=[];page.on('pageerror',lambda error: errors.append(str(error)))
            page.set_content(html,wait_until='load')
            for theme in ['light','dark']:
                page.evaluate('(t)=>document.documentElement.dataset.theme=t',theme)
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,theme)
                assert page.locator('.pp-partnership-benefits li').count()==3
                assert page.locator('.pp-partnership-cta').get_attribute('href').startswith('mailto:')
                assert page.locator('.pp-partnership-cta').is_visible()
                assert page.locator('[data-partnership-active]').count()==0
                assert page.locator('.pp-partnership-result').is_visible()
                assert page.locator('.pp-partnership-node .pp-brand-logo').count()==1
                assert page.locator('.pp-logo-frame').evaluate("(e)=>getComputedStyle(e).animationName")=='none'
                if width<=1024:
                    rail=page.locator('.pp-partnership-benefits')
                    assert rail.evaluate("(e)=>getComputedStyle(e).overflowX")=='auto'
                    assert rail.evaluate("(e)=>e.scrollWidth>e.clientWidth"),width
                    rail.evaluate("(e)=>e.scrollLeft=e.scrollWidth")
                    assert rail.evaluate("(e)=>e.scrollLeft>0"),width
                    rail.evaluate("(e)=>e.scrollLeft=0")
            assert not errors,errors
            page.close()
        for width,height in [(1280,720),(1366,768),(1440,900),(1920,1080)]:
            desktop=browser.new_page(viewport={'width':width,'height':height},reduced_motion='reduce')
            desktop.set_content(html,wait_until='load')
            panel=desktop.locator('.pp-partnership-panel').bounding_box()
            assert panel['height']<=height-90,(width,height,panel)
            assert desktop.locator('.pp-partnership-benefits').evaluate("(e)=>getComputedStyle(e).display")=='grid'
            desktop.close()
        page=browser.new_page(viewport={'width':1440,'height':900})
        page.set_content(html,wait_until='load')
        page.locator('.pp-partnership-diagram').scroll_into_view_if_needed()
        page.wait_for_selector('[data-partnership-active]',state='attached')
        assert page.locator('.pp-partnership-signal-left').evaluate("(e)=>getComputedStyle(e).animationName")=='ppp-signal'
        assert page.locator('.pp-partnership-result').evaluate("(e)=>getComputedStyle(e,'::after').animationName")=='ppp-result-scan'
        assert page.locator('.pp-logo-leaf').evaluate("(e)=>getComputedStyle(e).animationName")=='pp-logo-fill'
        for selector,pseudo in [('.pp-logo-leaf',None),('.pp-partnership-signal-left',None),('.pp-partnership-result','::after')]:
            timing=page.locator(selector).evaluate("(e,p)=>[getComputedStyle(e,p).animationDuration,getComputedStyle(e,p).animationIterationCount]",pseudo)
            assert timing==['3s','infinite'],(selector,timing)
        assert page.locator('.pp-partnership-studio-icon path').evaluate("(e)=>getComputedStyle(e).animationName")=='ppp-icon-draw'
        page.evaluate("document.documentElement.dataset.motion='off';document.dispatchEvent(new Event('pp-motion-change'))")
        assert page.locator('[data-partnership-active]').count()==0
        assert page.locator('.pp-logo-leaf').evaluate("(e)=>getComputedStyle(e).animationName")=='none'
        assert page.locator('.pp-partnership-result').evaluate("(e)=>getComputedStyle(e,'::after').animationName")=='none'
        page.evaluate("document.documentElement.dataset.motion='on';document.dispatchEvent(new Event('pp-motion-change'))")
        page.wait_for_selector('[data-partnership-active]',state='attached')
        page.evaluate("document.querySelector('dialog').showModal()")
        page.wait_for_selector('[data-partnership-active]',state='detached')
        page.evaluate("document.querySelector('dialog').close()")
        page.wait_for_selector('[data-partnership-active]',state='attached')
        page.evaluate('scrollTo(0,document.body.scrollHeight)')
        page.wait_for_selector('[data-partnership-active]',state='detached')
        page.close()
        context=browser.new_context(java_script_enabled=False,viewport={'width':390,'height':844})
        page=context.new_page();page.set_content(html)
        assert page.locator('#pp-partnership-title').is_visible()
        assert page.locator('.pp-partnership-cta').is_visible()
        context.close();browser.close()
    print('PASS: seven widths, both themes, motion preference, dialog, offscreen and no-JS fallback')
if __name__=='__main__': main()
