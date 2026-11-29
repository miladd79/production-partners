"""Real PHP and CSS in Chromium, modules loaded from data URLs."""
import importlib.util, os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('bd', ROOT/'tests/beyond-design-isolated.py')
bd=importlib.util.module_from_spec(spec);spec.loader.exec_module(bd)
measure="""()=>[...document.querySelectorAll('[data-kinetic]')].map(e=>{let r=e.getBoundingClientRect();return [r.x,r.y+scrollY,r.width,r.height]})"""
with sync_playwright() as p:
    opts={'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_EXECUTABLE'):opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
    b=p.chromium.launch(**opts)
    for w,h in [(1440,900),(1536,705),(768,1024),(390,844),(320,640)]:
        page=b.new_page(viewport={'width':w,'height':h}); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(bd.document());page.evaluate('document.fonts.ready')
        before=page.evaluate(measure); original=page.locator('.bd-title').inner_text()
        page.add_script_tag(type='module',content=bd.SCRIPT)
        page.wait_for_function("document.querySelector('.bd-title-line:first-child').dataset.kineticState==='pending'",timeout=5000)
        after=page.evaluate(measure)
        assert all(abs(a-b)<1 for row1,row2 in zip(before,after) for a,b in zip(row1,row2)),(w,before,after)
        # Enter the bottom 10% first: the reveal must remain pending.
        page.evaluate("()=>{const r=document.querySelector('.bd-title-line:first-child').getBoundingClientRect();scrollTo(0,scrollY+r.top-innerHeight*.90)}")
        page.wait_for_timeout(180)
        assert page.locator('.bd-title-line:first-child').get_attribute('data-kinetic-state')=='pending'
        assert page.locator('.bd-title-line:nth-child(2)').get_attribute('data-kinetic-state')=='pending'
        # Then move past the 70% activation line.
        page.evaluate("()=>{const r=document.querySelector('.bd-title-line:first-child').getBoundingClientRect();scrollTo(0,scrollY+r.top-innerHeight*.65)}")
        page.wait_for_function("document.querySelector('.bd-title-line:first-child').classList.contains('kt-active')",timeout=5000)
        assert page.locator('.bd-title-line:first-child .kt-unit').count()>=1
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.wait_for_function("document.querySelector('.bd-title-line:first-child').dataset.kineticState==='done'",timeout=5000)
        for selector in ('.bd-title-line:nth-child(2)','.bd-title-line:nth-child(3)','.bd-services','.bd-lead','.bd-partner-copy h3','.bd-end [data-kinetic]'):
            page.locator(selector).evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
            page.wait_for_function('(s)=>document.querySelector(s).dataset.kineticState===\'done\'',arg=selector,timeout=5000)
        page.evaluate('scrollTo(0,0)');page.wait_for_timeout(100)
        assert page.locator('.bd-title').inner_text()==original
        assert page.locator('.bd-title .kt-overlay').count()==0
        assert page.locator('.bd-partner').evaluate('e=>e.scrollTop')==0
        final=page.evaluate(measure)
        assert all(abs(a-b)<1 for row1,row2 in zip(before,final) for a,b in zip(row1,row2)),(w,before,final)
        assert not errors,errors
        print('PASS',w,h,'delayed viewport trigger, stable geometry, line units, reveals, cleanup',flush=True);page.close()
    page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');page.set_content(bd.document());page.add_script_tag(type='module',content=bd.SCRIPT);page.wait_for_timeout(150)
    assert page.locator('.kt-pending,.kt-active').count()==0
    page.close()
    # Synthetic short footer proves the fallback when the trigger line is unreachable.
    page=b.new_page(viewport={'width':390,'height':844})
    page.set_content('<!doctype html><div style="height:1600px"></div><p data-kinetic="subtle" style="margin:0">Last visible text</p>')
    engine=(ROOT/'assets/js/kinetic-text.js').read_text()
    page.add_script_tag(type='module',content=engine+'\ninitKineticText();')
    page.wait_for_function("document.querySelector('p').dataset.kineticState==='pending'",timeout=5000)
    page.evaluate('scrollTo(0,document.documentElement.scrollHeight)')
    page.wait_for_function("document.querySelector('p').dataset.kineticState==='done'",timeout=5000)
    assert page.locator('p').evaluate('e=>e.getBoundingClientRect().top')>844*.70
    page.close()
    # Reverse out of the trigger band, but not out of the real viewport.
    page=b.new_page(viewport={'width':390,'height':844})
    page.set_content('<!doctype html><div style="height:1600px"></div><p data-kinetic="center-wave" style="margin:0">Together.</p><div style="height:1600px"></div>')
    page.add_script_tag(type='module',content=engine+'\ninitKineticText();')
    page.wait_for_function("document.querySelector('p').dataset.kineticState==='pending'",timeout=5000)
    page.evaluate("()=>{const r=document.querySelector('p').getBoundingClientRect();scrollTo(0,scrollY+r.top-innerHeight*.65)}")
    page.wait_for_function("document.querySelector('p').classList.contains('kt-active')",timeout=5000)
    page.evaluate("()=>{const r=document.querySelector('p').getBoundingClientRect();scrollTo(0,scrollY+r.top-innerHeight*.90)}")
    page.wait_for_timeout(100)
    assert page.locator('p').evaluate("e=>e.classList.contains('kt-active')",timeout=5000)
    page.wait_for_function("document.querySelector('p').dataset.kineticState==='done'",timeout=5000)
    page.close();b.close()
print('PASS page-end fallback and reverse within viewport')
print('PASS reduced motion')
