"""Isolated first-paint regression using actual PHP markup, local CSS and boot JS.
This is not an HTTP/WebGL or full scroll-engine integration test.
Run: python tests/entrance-first-paint.py (Playwright + Chromium required).
"""
import os
import re
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def document(boot=True):
    # Windows Herd exposes php.bat; shell=True lets CreateProcess resolve it.
    html = subprocess.check_output('php index.php', cwd=ROOT, text=True, shell=True)
    html = re.sub(r'<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>',
                  lambda m: '<style>' + (ROOT / m[1]).read_text() + '</style>', html)
    html = re.sub(r'<link\b[^>]*rel="preload"[^>]*>', '', html)
    html = re.sub(r'<script\b[^>]*src="([^"]+)"[^>]*></script>',
                  lambda m: '<script>' + (ROOT / m[1]).read_text() + '</script>'
                  if boot and m[1].endswith('boot-scroll.js') else '', html)
    if not boot:
        html = re.sub(r'<script id="boot-scroll">.*?</script>', '', html, flags=re.S)
    # This deliberately excludes GSAP, main.js and the vendor runtime: entrance
    # must finish even if every deferred dependency is missing or very late.
    return html


PROBE = """() => ({state:document.documentElement.dataset.entranceState || null,
    lines:[...document.querySelectorAll('.hero-line-inner')].map(el=>{
      const a=el.getBoundingClientRect(), b=el.parentElement.getBoundingClientRect();
      const t=getComputedStyle(el).transform;
      return {visible:Math.max(0, Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))/Math.max(1,a.height),
        y:t==='none'?0:new DOMMatrix(t).m42};
    }), desc:+getComputedStyle(document.querySelector('.hero-description')).opacity})"""


def run():
    with sync_playwright() as p:
        options={'args':['--no-sandbox']}
        if os.environ.get('CHROMIUM_EXECUTABLE'):
            options['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
        browser=p.chromium.launch(**options)
        for viewport in [{'width':1440,'height':900},{'width':1280,'height':550},{'width':390,'height':844}]:
            page=browser.new_page(viewport=viewport, reduced_motion='no-preference')
            page.set_content(document(),wait_until='domcontentloaded')
            samples=[]
            # ~2.7s cinematic entrance: sample across the full timeline.
            for _ in range(40):
                samples.append(page.evaluate(PROBE))
                page.wait_for_timeout(75)
            page.wait_for_timeout(200)
            end=page.evaluate(PROBE)
            assert end['state']=='complete', end
            assert all(l['visible']>.95 and abs(l['y'])<1 for l in end['lines']),end
            assert any(.05 < s['lines'][0]['visible'] < .95 for s in samples), samples
            assert any(s['lines'][0]['visible'] > s['lines'][2]['visible']+.1 for s in samples),samples
            # Loading the deferred entry point after completion must never re-arm it.
            source=(ROOT/'assets/js/hero-entrance.js').read_text()
            page.evaluate('''async source=>{const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));try{const m=await import(url);m.playHeroEntrance(null);}finally{URL.revokeObjectURL(url)}}''',source)
            assert page.evaluate(PROBE)['state']=='complete'
            assert all(l['visible']>.95 for l in page.evaluate(PROBE)['lines'])
            print('PASS first paint, progressive reveal, missing dependencies, late main:',viewport)
            page.close()
        page=browser.new_page(reduced_motion='reduce')
        page.set_content(document(),wait_until='domcontentloaded')
        assert page.evaluate(PROBE)['state']=='complete'
        assert all(l['visible']>.95 for l in page.evaluate(PROBE)['lines'])
        print('PASS reduced motion')
        page.close()
        page=browser.new_page()
        page.set_content(document(boot=False),wait_until='domcontentloaded')
        assert page.evaluate(PROBE)['state'] is None
        assert all(l['visible']>.95 for l in page.evaluate(PROBE)['lines'])
        print('PASS missing boot script / static markup')
        page.close()
        page=browser.new_page()
        page.set_content(document(),wait_until='domcontentloaded')
        page.mouse.wheel(0,300)
        page.wait_for_timeout(120)
        assert page.evaluate(PROBE)['state']=='complete'
        print('PASS user scroll cancels entrance')
        browser.close()


if __name__=='__main__':
    run()
