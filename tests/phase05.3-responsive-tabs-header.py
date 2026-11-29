"""Phase 05.3 — responsive horizontal capability tabs and tablet/mobile header CTA placement.
Run from the project root: python tests/phase05.3-responsive-tabs-header.py
Requires PHP, Playwright and Chromium. Uses the real PHP templates and project CSS/JS.
"""
from __future__ import annotations
import importlib.util, os, re
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('wp_test',ROOT/'tests/why-partner-isolated.py')
wp=importlib.util.module_from_spec(spec);spec.loader.exec_module(wp)
header=(ROOT/'assets/js/header.js').read_text()

def run():
    with sync_playwright() as p:
        opts={'args':['--no-sandbox']}
        if os.getenv('CHROMIUM_EXECUTABLE'): opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
        browser=p.chromium.launch(**opts)
        for width,height in [(1440,900),(1024,768),(820,1180),(768,1024),(390,844),(320,640)]:
            html=wp.document(ROOT)
            page,errors=wp.setup_page(browser,html,width,height,'reduce')
            page.evaluate("document.body.classList.add('js')")
            page.add_script_tag(type='module',content=header+'\ninitHeader();')
            page.evaluate("document.querySelector('#why-partner').scrollIntoView({block:'start'})")
            listbox=page.locator('.wp-tabs')
            expected='horizontal' if width<=1024 else 'vertical'
            assert listbox.get_attribute('aria-orientation')==expected,(width,listbox.get_attribute('aria-orientation'))
            if width<=1024:
                assert listbox.evaluate("e=>getComputedStyle(e).display")=='flex'
                rail=listbox.evaluate("e=>({client:e.clientWidth,scroll:e.scrollWidth})")
                assert rail['scroll']>rail['client']+8,(width,rail)
                listbox.evaluate('e=>{e.scrollLeft=e.scrollWidth}')
                assert listbox.evaluate('e=>e.scrollLeft')>0,width
                # Horizontal tab keyboard semantics and focus reveal.
                page.locator('#wp-tab-print').focus();page.keyboard.press('ArrowRight')
                assert page.locator('#wp-tab-fabricate').evaluate('e=>e===document.activeElement'),width
                page.keyboard.press('ArrowRight')
                assert page.locator('#wp-tab-install').evaluate('e=>e===document.activeElement'),width
                assert listbox.evaluate('e=>e.scrollLeft')>0,width
                page.keyboard.press('ArrowLeft')
                assert page.locator('#wp-tab-fabricate').evaluate('e=>e===document.activeElement'),width
                # CTA exists only inside the menu at this breakpoint.
                assert page.locator('.header-cta--desktop').evaluate('e=>getComputedStyle(e).display')=='none',width
                assert page.locator('.header-cta--menu').count()==1
                assert page.locator('.menu-toggle').is_visible(),width
                page.locator('.menu-toggle').click()
                assert page.locator('#site-nav').evaluate("e=>e.classList.contains('is-open')"),width
                assert page.locator('.header-cta--menu').is_visible(),width
                assert page.locator('.header-cta--menu .button-label').inner_text()=="Let's Talk"
                page.keyboard.press('Escape')
                assert not page.locator('#site-nav').evaluate("e=>e.classList.contains('is-open')"),width
                # Crossing the breakpoint closes the menu and restores desktop CTA + vertical tabs.
                page.locator('.menu-toggle').click()
                page.set_viewport_size({'width':1280,'height':height})
                page.wait_for_function("!document.querySelector('#site-nav').classList.contains('is-open')")
                assert page.locator('.header-cta--desktop').is_visible()
                assert page.locator('.header-cta--menu').evaluate('e=>getComputedStyle(e).display')=='none'
                assert listbox.get_attribute('aria-orientation')=='vertical'
            else:
                assert listbox.evaluate("e=>getComputedStyle(e).display")=='grid'
                assert page.locator('.header-cta--desktop').is_visible()
                assert page.locator('.header-cta--menu').evaluate('e=>getComputedStyle(e).display')=='none'
                assert not page.locator('.menu-toggle').is_visible()
                page.locator('#wp-tab-print').focus();page.keyboard.press('ArrowDown')
                assert page.locator('#wp-tab-fabricate').evaluate('e=>e===document.activeElement')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
            assert not errors,(width,errors)
            print('PASS responsive tabs + header',width,height,flush=True)
            page.close()

        # The static/no-JS fallback keeps the CTA available in the expanded inline navigation.
        for width,height in [(1024,768),(390,844)]:
            html=wp.document(ROOT)
            page=browser.new_page(viewport={'width':width,'height':height},java_script_enabled=False)
            page.set_content(html)
            assert page.locator('.menu-toggle').evaluate('e=>getComputedStyle(e).display')=='none'
            assert page.locator('.site-nav').is_visible()
            assert page.locator('.header-cta--desktop').evaluate('e=>getComputedStyle(e).display')=='none'
            assert page.locator('.header-cta--menu').is_visible()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            page.close()
        browser.close()
    print('PASS Phase 05.3 — all viewport, keyboard, no-JS and no-overflow checks.')

if __name__=='__main__': run()
