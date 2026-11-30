"""Isolated browser QA for Phase 07.1. Requires PHP and Python Playwright/Chromium."""
from pathlib import Path
import subprocess, shutil, os
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
def fixture():
    markup = subprocess.check_output(['php','-r', "function e($v){return htmlspecialchars((string)$v, ENT_QUOTES, 'UTF-8');} $site=require 'config/site.php'; require 'components/icons.php'; require 'components/partnership.php';"], cwd=ROOT,text=True)
    styles = '\n'.join((ROOT/p).read_text(encoding='utf-8') for p in ['assets/css/main.css','assets/css/design-tokens.css','assets/css/layout-system.css','assets/css/partnership.css'])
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
            assert not errors,errors
            page.close()
        page=browser.new_page(viewport={'width':1440,'height':900})
        page.set_content(html,wait_until='load')
        page.locator('.pp-partnership-diagram').scroll_into_view_if_needed()
        page.wait_for_selector('[data-partnership-active]',state='attached')
        assert page.locator('.pp-partnership-signal-left').evaluate("(e)=>getComputedStyle(e).animationName")=='ppp-signal'
        page.evaluate("document.documentElement.dataset.motion='off';document.dispatchEvent(new Event('pp-motion-change'))")
        assert page.locator('[data-partnership-active]').count()==0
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
