"""PHP + actual CSS/JS in Chromium; fixtures are temporary and never replace user files.
Run: python tests/why-partner-isolated.py (Playwright + PHP + Chromium).
"""
import os, re, subprocess, importlib.util, tempfile, shutil, mimetypes
from pathlib import Path
from urllib.parse import quote
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('bd',ROOT/'tests/beyond-design-isolated.py'); bd=importlib.util.module_from_spec(spec);spec.loader.exec_module(bd)

def module():
    s=(ROOT/'assets/js/why-partner.js').read_text()
    for name in ('kinetic-text','element-reveal','beyond-slider'):
        s=s.replace('./'+name+'.js',bd.data((ROOT/f'assets/js/{name}.js').read_bytes(),'text/javascript'))
    return s

def document(project):
    # Existing isolated HTML utility reads the actual PHP template and local fonts/CSS.
    old=bd.ROOT;bd.ROOT=project
    try: html=bd.document()
    finally: bd.ROOT=old
    html=html.replace('</head>','<style>'+(ROOT/'assets/css/why-partner.css').read_text()+'</style></head>')
    for name in ('print','fabricate','install'):
        for f in (project/'assets/media'/name).glob('*'):
            if f.is_file() and not f.name.startswith('.'):
                html=html.replace(f'assets/media/{name}/'+quote(f.name,safe=''),bd.data(f.read_bytes(),mimetypes.guess_type(f.name)[0] or 'application/octet-stream'))
    return html

def fixture(folder, name, color):
    (folder/name).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="{color}"/><circle cx="400" cy="250" r="110" fill="#ffffff" opacity=".25"/></svg>')

def setup_page(b, html, w=1440,h=900, reduced='no-preference'):
    page=b.new_page(viewport={'width':w,'height':h},reduced_motion=reduced);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content(html);page.add_script_tag(type='module',content=module());page.wait_for_selector('[data-wp-ready]',state='attached');page.evaluate('document.fonts.ready');return page,errors

def run():
    with tempfile.TemporaryDirectory() as td:
        project=Path(td)/'project';shutil.copytree(ROOT,project,ignore=shutil.ignore_patterns('.git','artifacts','__pycache__','vendor','hero'))
        for name in ('print','fabricate','install'):
            d=project/'assets/media'/name
            for f in d.iterdir():
                if f.is_file() and f.name!='.gitkeep':f.unlink()
        empty=document(project)
        for name in ('print','fabricate','install'):
            d=project/'assets/media'/name;fixture(d,'2 sample.svg','#426c59');fixture(d,'10 sample.svg','#a25e52')
        fixture(project/'assets/media/print','20 sample.svg','#637f9f')
        html=document(project)
        with sync_playwright() as p:
            opts={'args':['--no-sandbox']}
            if os.getenv('CHROMIUM_EXECUTABLE'):opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
            b=p.chromium.launch(**opts)
            for w,h in [(1920,1080),(1440,900),(1536,705),(1024,768),(768,1024),(390,844),(320,640)]:
                page,errors=setup_page(b,html,w,h,'reduce');page.evaluate("document.querySelector('#why-partner').scrollIntoView()")
                for theme in ['light','dark']:
                    page.evaluate('(v)=>document.documentElement.dataset.theme=v',theme)
                    for key in ['print','fabricate','install']:
                        page.locator(f'#wp-tab-{key}').click();panel=page.locator(f'#wp-panel-{key}');assert panel.is_visible();assert page.locator('.wp-panel:visible').count()==1
                        assert page.locator(f'#wp-tab-{key}').get_attribute('aria-selected')=='true'
                        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                        assert page.locator('.wp-metric').evaluate_all('(els)=>els.every(e=>e.scrollWidth<=e.clientWidth+1)')
                        assert page.locator('.wp-tab').evaluate_all('(els)=>els.every(e=>e.scrollWidth<=e.clientWidth+1)')
                        assert panel.bounding_box()['width']>0
                    assert page.locator('[data-wp-count]').all_text_contents()==['12','2,000','300','5']
                assert not errors,errors;page.close();print('PASS responsive + both themes',w,h,flush=True)
            page,errors=setup_page(b,html);page.locator('.wp-metrics').scroll_into_view_if_needed();page.wait_for_function("[...document.querySelectorAll('.wp-metric')].every(e=>e.dataset.countState==='done')",timeout=6000);assert page.locator('[data-wp-count]').all_text_contents()==['12','2,000','300','5']
            page.locator('#wp-panel-print').scroll_into_view_if_needed();page.mouse.move(1,1);page.wait_for_function("document.querySelector('#wp-panel-print').dataset.slideCurrent==='0'")
            page.locator('#wp-panel-print .bd-slide-dot').nth(1).click();page.wait_for_function("document.querySelector('#wp-panel-print').dataset.slideCurrent==='1'")
            page.locator('#wp-tab-fabricate').click();page.locator('#wp-panel-fabricate').scroll_into_view_if_needed();page.mouse.move(1,1)
            page.wait_for_function("document.querySelector('#wp-panel-fabricate').dataset.slideCurrent==='0'")
            page.wait_for_function("document.querySelector('#wp-panel-fabricate').dataset.slideCurrent==='1'",timeout=8500)
            assert page.locator('#wp-panel-print').get_attribute('data-slide-current')=='1'
            page.locator('#wp-panel-fabricate .wp-frame').hover();page.wait_for_timeout(5600);assert page.locator('#wp-panel-fabricate').get_attribute('data-slide-current')=='1'
            page.mouse.move(1,1);page.wait_for_function("document.querySelector('#wp-panel-fabricate').dataset.slideCurrent==='0'",timeout=8500)
            page.locator('#wp-tab-print').click();assert page.locator('#wp-panel-print').get_attribute('data-slide-current')=='1'
            page.locator('#wp-tab-print').focus();page.keyboard.press('End');assert page.locator('#wp-tab-install').evaluate('e=>e===document.activeElement');page.keyboard.press('Enter');assert page.locator('#wp-panel-install').is_visible()
            page.evaluate("document.documentElement.dataset.motion='off';document.dispatchEvent(new Event('pp-motion-change'))")
            page.locator('#wp-panel-install').scroll_into_view_if_needed();page.wait_for_function("document.querySelector('#wp-panel-install').dataset.slideCurrent==='0'");page.mouse.move(1,1);page.wait_for_timeout(5400);assert page.locator('#wp-panel-install').get_attribute('data-slide-current')=='0'
            assert not errors,errors;page.close();print('PASS counters, independent autoplay, hover, loop, keyboard and motion preference',flush=True)
            page,errors=setup_page(b,empty);page.locator('#wp-tab-install').click();assert page.locator('#wp-panel-install .wp-placeholder').is_visible();assert page.locator('.wp .bd-slide').count()==0;assert not errors;page.close();b.close()
            print('PASS empty media fallback',flush=True)
if __name__=='__main__':run()
