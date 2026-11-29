"""Phase 02.5: verify real PHP markup and both reveal systems in Chromium."""
import importlib.util, os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('bd',ROOT/'tests/beyond-design-isolated.py')
bd=importlib.util.module_from_spec(spec);spec.loader.exec_module(bd)
MARKS='.bd-glass-row,.bd-services,.bd-partner,.bd-partner-copy h3,.bd-lead'
MEASURE=f"()=>[...document.querySelectorAll('{MARKS}')].map(e=>{{let r=e.getBoundingClientRect();return [r.x,r.y+scrollY,r.width,r.height]}})"
def scroll(page,sel,fraction):
    page.evaluate('([s,f])=>{const r=document.querySelector(s).getBoundingClientRect();scrollTo({top:scrollY+r.top-innerHeight*f,behavior:"instant"})}',[sel,fraction])
def waitstate(page,sel,attr,state):
    page.wait_for_function('([s,a,v])=>document.querySelector(s).getAttribute(a)===v',arg=[sel,attr,state],timeout=4000)
with sync_playwright() as p:
    opts={'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_EXECUTABLE'):opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
    b=p.chromium.launch(**opts)
    for w,h in [(1440,900),(1536,705),(768,1024),(390,844),(320,640)]:
        page=b.new_page(viewport={'width':w,'height':h});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(bd.document());page.evaluate('document.fonts.ready')
        # Extend beyond the current temporary page end to test ordinary trigger positions.
        page.evaluate("()=>{const d=document.createElement('div');d.style.height='1600px';document.body.append(d)}")
        before=page.evaluate(MEASURE)
        assert page.locator('.bd-glass').evaluate('e=>getComputedStyle(e).opacity')=='1'
        page.add_script_tag(type='module',content=bd.SCRIPT)
        waitstate(page,'.bd-glass-row','data-reveal-state','pending')
        scroll(page,'.bd-glass-row',.93);page.wait_for_timeout(100)
        assert page.locator('.bd-glass-row').get_attribute('data-reveal-state')=='pending'
        scroll(page,'.bd-glass-row',.84);waitstate(page,'.bd-glass-row','data-reveal-state','active')
        assert page.locator('.bd-services').get_attribute('data-kinetic-state')=='pending'
        assert page.locator('.bd-glass').evaluate('e=>e.getAnimations().length')==1
        scroll(page,'.bd-services',.79);page.wait_for_function("document.querySelector('.bd-services').classList.contains('kt-active')",timeout=4000)
        waitstate(page,'.bd-services','data-kinetic-state','done')
        waitstate(page,'.bd-glass-row','data-reveal-state','done')
        scroll(page,'.bd-partner',.80);waitstate(page,'.bd-partner','data-reveal-state','active')
        assert page.locator('.bd-partner-copy h3').get_attribute('data-kinetic-state')=='pending'
        waitstate(page,'.bd-partner','data-reveal-state','done')
        scroll(page,'.bd-partner-copy h3',.65);waitstate(page,'.bd-partner-copy h3','data-kinetic-state','done')
        page.locator('.bd-partner-mark img').evaluate('e=>e.scrollIntoView({block:"center",behavior:"instant"})')
        waitstate(page,'.bd-partner-mark img','data-reveal-state','done')
        assert page.locator('.bd-partner').evaluate('e=>e.scrollTop')==0
        page.evaluate('scrollTo({top:0,behavior:"instant"})');page.wait_for_timeout(100)
        after=page.evaluate(MEASURE)
        assert all(abs(a-c)<1 for x,y in zip(before,after) for a,c in zip(x,y)),(w,before,after)
        assert page.locator('.bd-glass-row').get_attribute('data-reveal-state')=='done'
        assert page.locator('.bd-glass').evaluate('e=>e.getAnimations().length')==0
        assert not errors,errors
        print('PASS',w,h,'glass and panel before text, geometry, cleanup, reverse',flush=True);page.close()
    page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');page.set_content(bd.document());page.add_script_tag(type='module',content=bd.SCRIPT);page.wait_for_timeout(120)
    assert page.locator('[data-reveal-state="pending"],[data-reveal-state="active"]').count()==0
    assert page.locator('.bd-partner').evaluate('e=>getComputedStyle(e).opacity')=='1'
    page.close()
    page=b.new_page(viewport={'width':390,'height':844});page.set_content(bd.document());page.add_script_tag(type='module',content=bd.SCRIPT)
    waitstate(page,'.bd-partner','data-reveal-state','pending')
    page.locator('.bd-partner-mark a').evaluate('e=>e.focus({preventScroll:true})')
    waitstate(page,'.bd-partner','data-reveal-state','done')
    assert page.locator('.bd-partner').evaluate('e=>getComputedStyle(e).opacity')=='1'
    page.close()
    # End-of-page element cannot reach its ordinary trigger band.
    page=b.new_page(viewport={'width':390,'height':844});page.set_content('<!doctype html><div style="height:1600px"></div><div data-element-reveal="panel" style="height:20px">End</div>')
    page.add_script_tag(type='module',content=(ROOT/'assets/js/element-reveal.js').read_text()+'\ninitElementReveal();')
    waitstate(page,'[data-element-reveal]','data-reveal-state','pending')
    page.evaluate('scrollTo(0,document.documentElement.scrollHeight)')
    waitstate(page,'[data-element-reveal]','data-reveal-state','done')
    assert page.locator('[data-element-reveal]').evaluate('e=>e.getBoundingClientRect().top')>844*.85
    page.close();b.close()
print('PASS reduced motion, keyboard focus and page-end fallback')
