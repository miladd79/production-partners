"""Actual PHP/CSS/JS in isolated Chromium; accelerated timing for regression tests."""
import importlib.util, os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('bd',ROOT/'tests/beyond-design-isolated.py')
bd=importlib.util.module_from_spec(spec);spec.loader.exec_module(bd)
# Phase 03.2 retires the mount in this section; the standalone engine remains
# covered by material-typography.test.mjs until it is used in another section.
if 'initMaterialTypography(section' not in (ROOT/'assets/js/beyond-design.js').read_text():
    print('SKIP: Material Typography is no longer mounted in Beyond the Design (Phase 03.2).')
    raise SystemExit(0)
script=bd.SCRIPT.replace('initMaterialTypography(section);','initMaterialTypography(section, {hold:350,dissolve:250,assemble:250,maxTransitions:Infinity});')
state="document.querySelector('.bd-composition').dataset.materialState"
frame="document.querySelector('.bd-composition').dataset.materialFrame"
measure="()=>[...document.querySelectorAll('.bd-title,.bd-design,.bd-build,.bd-together,.bd-glass-row,.bd-intro,.bd-partner')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top+scrollY,r.width,r.height]})"
def geometry(page,baseline):
    assert all(abs(a-b)<1 for x,y in zip(baseline,page.evaluate(measure)) for a,b in zip(x,y)), (baseline,page.evaluate(measure))
def center(page):
    page.evaluate("document.querySelector('.bd-title').scrollIntoView({block:'center',behavior:'instant'})")
def wait(page,s):page.wait_for_function(s,timeout=8000)
with sync_playwright() as p:
    opts={'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_EXECUTABLE'):opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
    browser=p.chromium.launch(**opts)
    for w,h in [(1440,900),(1536,705),(768,1024),(390,844),(320,640)]:
        page=browser.new_page(viewport={'width':w,'height':h});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(bd.document());page.evaluate('document.fonts.ready');baseline=page.evaluate(measure)
        page.add_script_tag(type='module',content=script);page.wait_for_timeout(100)
        assert page.evaluate(state)=='waiting';assert page.locator('.bd-mist-canvas').count()==0
        center(page);wait(page,f'{state}==="transition"');wait(page,"document.querySelector('.bd-mist-canvas').getContext('2d').getImageData(0,0,document.querySelector('.bd-mist-canvas').width,document.querySelector('.bd-mist-canvas').height).data.some((v,i)=>i%4===3&&v>0)")
        wait(page,f'{frame}==="1" && {state}==="hold"');geometry(page,baseline)
        assert page.locator('.bd-mist-canvas').count()==0
        assert page.locator('.bd-mist-alt').all_text_contents()==['Imagine.','Create.','Without limits.']
        rects=page.locator('.bd-mist-alt').evaluate_all('(es)=>es.map(e=>{let r=e.getBoundingClientRect();return [r.left,r.right,r.width]})')
        assert rects[0][1]<rects[1][0] and rects[2][0]>=0 and rects[2][1]<=w,(w,rects)
        wait(page,f'{frame}==="2" && {state}==="hold"');geometry(page,baseline)
        assert page.locator('.bd-mist-alt').all_text_contents()==['Inspire.','Deliver.','With precision.']
        count="Number(document.querySelector('.bd-composition').dataset.materialTransitions||0)"
        wait(page,f'{count}===3 && {frame}==="0" && {state}==="hold"');geometry(page,baseline)
        assert page.locator('.bd-mist-canvas').count()==0
        wait(page,f'{count}===4 && {frame}==="1" && {state}==="hold"');geometry(page,baseline)
        assert page.locator('.bd-mist-canvas').count()==0
        wait(page,f'{count}===7 && {frame}==="1" && {state}==="hold"');geometry(page,baseline)
        assert page.locator('.bd-mist-canvas').count()==0
        page.evaluate("document.documentElement.dataset.motion='off';document.dispatchEvent(new Event('pp-motion-change'))");wait(page,f'{state}==="waiting"')
        assert page.locator('.bd-mist-canvas,.bd-mist-stop').count()==0
        assert page.locator('.bd-mist-original').all_text_contents()==['Design.','Build.','Together.']
        assert not errors,errors
        print('PASS',w,h,'seven transitions, repeated loops, particles, geometry and cleanup',flush=True);page.close()
    page=browser.new_page(viewport={'width':390,'height':844});page.set_content(bd.document());page.evaluate('document.fonts.ready');page.add_script_tag(type='module',content=script);center(page)
    wait(page,f'{state}==="transition"');page.evaluate('scrollTo({top:0,behavior:"instant"})');wait(page,f'{state}==="waiting"');page.wait_for_timeout(700)
    assert page.locator('.bd-mist-canvas').count()==0 and page.evaluate(frame)=='0'
    center(page);wait(page,f'{frame}==="1" && {state}==="hold"');wait(page,f'{state}==="transition"')
    page.evaluate('scrollTo({top:0,behavior:"instant"})');wait(page,f'{state}==="waiting"');page.wait_for_timeout(1000)
    assert page.locator('.bd-mist-canvas').count()==0 and page.evaluate(frame)=='1'
    assert page.locator('.bd-composition').get_attribute('data-material-transitions')=='1'
    center(page);wait(page,f'{frame}==="2" && {state}==="hold"');page.evaluate("document.documentElement.dataset.motion='off';document.dispatchEvent(new Event('pp-motion-change'))");wait(page,f'{state}==="waiting"');assert page.locator('.bd-mist-canvas').count()==0
    page.close()
    page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');page.set_content(bd.document());page.add_script_tag(type='module',content=script);center(page);page.wait_for_timeout(1000)
    assert page.locator('.bd-mist-canvas,.bd-mist-alt').count()==0 and page.locator('.bd-mist-stop').count()==0;browser.close()
print('PASS offscreen interruption, stop control and reduced motion')
