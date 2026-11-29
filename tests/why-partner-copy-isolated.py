"""Phase 04.2.1: capability copy enters early, without changing other presets."""
import importlib.util, os
from pathlib import Path
from playwright.sync_api import sync_playwright
spec=importlib.util.spec_from_file_location('wp',Path(__file__).with_name('why-partner-isolated.py'))
w=importlib.util.module_from_spec(spec);spec.loader.exec_module(w)
html=w.document(w.ROOT)

def reveal_tab_horizontally(page, selector):
    page.evaluate('''sel=>{const el=document.querySelector(sel),rail=el.closest('.wp-tabs');if(!rail)return;const r=el.getBoundingClientRect(),box=rail.getBoundingClientRect();if(r.left<box.left)rail.scrollLeft+=r.left-box.left;else if(r.right>box.right)rail.scrollLeft+=r.right-box.right;}''',selector)

def place(page, selector, fraction):
    actual=page.evaluate('''([sel,f])=>{const el=document.querySelector(sel);const h=document.documentElement.clientHeight;scrollTo({top:scrollY+el.getBoundingClientRect().top-h*f,behavior:'instant'});return el.getBoundingClientRect().top/h}''',[selector,fraction])
    assert abs(actual-fraction)<.012,(selector,actual,fraction)

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or '/usr/bin/chromium',args=['--no-sandbox'])
    for width,height in [(1440,900),(390,844),(320,640)]:
        selectors=['#wp-services-title']+[f'#wp-tab-{key} .wp-tab-{part}' for key in ['print','fabricate','install'] for part in ['title','description']]
        for sel in selectors:
            # Fresh page: adjacent text may have already entered on a previous scroll.
            page,errors=w.setup_page(b,html,width,height)
            reveal_tab_horizontally(page,sel)
            place(page,sel,.90);page.wait_for_timeout(80)
            assert page.locator(sel).get_attribute('data-kinetic-state')=='pending',sel
            place(page,sel,.81)
            page.wait_for_function('s=>document.querySelector(s).classList.contains("kt-active")',arg=sel,timeout=1500)
            durations=page.locator(sel).evaluate('e=>e.getAnimations({subtree:true}).map(a=>a.effect.getTiming().duration)')
            assert durations==[300],(sel,durations)
            page.wait_for_function('s=>document.querySelector(s).dataset.kineticState==="done"',arg=sel,timeout=1500)
            assert page.locator('.wp-tab').evaluate_all('(els)=>els.every(e=>e.scrollWidth<=e.clientWidth+1)')
            assert not errors,errors;page.close()
        print('PASS early title/description, 300ms, no overflow',width,height,flush=True)
    page,errors=w.setup_page(b,html)
    place(page,'.wp-menu',.82)
    page.wait_for_function("document.querySelector('.wp-menu').dataset.revealState==='active'")
    assert page.locator('.wp-menu').evaluate('e=>e.getAnimations().map(a=>a.effect.getTiming().duration)')==[320]
    page.evaluate("document.documentElement.dataset.motion='off';document.dispatchEvent(new Event('pp-motion-change'))")
    assert page.locator('.wp-menu .kt-pending,.wp-menu .kt-active').count()==0
    assert not errors,errors;page.close()
    page,errors=w.setup_page(b,html,reduced='reduce');assert page.locator('.wp-menu .kt-pending,.wp-menu .kt-active').count()==0;assert not errors,errors;page.close();b.close()
    print('PASS panel 320ms and motion preferences',flush=True)
