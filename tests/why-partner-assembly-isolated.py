"""Phase 04.2: actual PHP/CSS/JS entrance timing in isolated Chromium."""
import importlib.util, os
from pathlib import Path
from playwright.sync_api import sync_playwright
p=Path(__file__).with_name('why-partner-isolated.py')
spec=importlib.util.spec_from_file_location('wp',p); w=importlib.util.module_from_spec(spec);spec.loader.exec_module(w)
html=w.document(w.ROOT)
DONE="[...document.querySelectorAll('.wp-metric')].every(e=>e.dataset.countState==='done')"
VALUES=['12','2,000','300','5']
with sync_playwright() as s:
    opts={'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_EXECUTABLE'):opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
    b=s.chromium.launch(**opts)
    for width,height in [(1440,900),(390,844)]:
        page,errors=w.setup_page(b,html,width,height)
        page.mouse.move(0,0)
        cards=page.locator('.wp-metric'); first=cards.first
        assert cards.evaluate_all("els=>els.every(e=>e.dataset.countState==='pending')")
        assert page.locator('[data-wp-count]').all_text_contents()==VALUES
        assert cards.evaluate_all("els=>els.every(e=>!e.hasAttribute('data-element-reveal')&&!e.querySelector('.wp-metric-label').hasAttribute('data-kinetic'))")
        page.evaluate("document.querySelector('.wp-metrics').scrollIntoView({block:'center',behavior:'instant'})")
        page.wait_for_function("document.querySelector('.wp-metric').dataset.countState==='running'")
        # Measure the actual animation tracks; no synthetic event or forced timeline.
        tracks=first.evaluate('''e=>e.getAnimations({subtree:true}).map(a=>({target:a.effect.target.className,frames:a.effect.getKeyframes(),timing:a.effect.getTiming()}))''')
        card=next(t for t in tracks if t['target']=='wp-metric')
        assert card['timing']['duration']==650 and card['frames'][0]['clipPath'].startswith('inset('),card
        assert ('filter' in card['frames'][0])==(width>900),card
        assert any('wp-number-current' in t['target'] and t['timing']['duration']==550 for t in tracks if isinstance(t['target'],str)),tracks
        assert any(t['target']=='wp-metric-label' and t['timing']['delay']==600 for t in tracks),tracks
        assert any(t['target']=='wp-plus' and t['timing']['delay']==1430 for t in tracks),tracks
        assert first.locator('.wp-metric-motion').evaluate('e=>getComputedStyle(e).animationName')=='none'
        page.wait_for_function("(()=>{let e=document.querySelector('[data-wp-count]');return +e.textContent>0 && +e.textContent<12})()",timeout=2000)
        page.wait_for_function("document.querySelector('.wp-metric').getAnimations().length===0",timeout=2000)
        assert first.evaluate('e=>getComputedStyle(e).filter')=='none'
        assert first.evaluate('e=>getComputedStyle(e).clipPath')=='none'
        page.wait_for_function(DONE,timeout=5000)
        assert page.locator('[data-wp-count]').all_text_contents()==VALUES
        assert cards.evaluate_all("els=>els.every(e=>e.scrollWidth<=e.clientWidth+1)")
        assert first.locator('.wp-metric-motion').evaluate('e=>getComputedStyle(e).animationName')!='none'
        page.evaluate('scrollTo(0,0)');page.wait_for_function("document.querySelectorAll('[data-wp-icon-live]').length===0")
        page.evaluate("document.querySelector('.wp-metrics').scrollIntoView({block:'center',behavior:'instant'})")
        assert page.locator('[data-wp-count]').all_text_contents()==VALUES
        assert cards.evaluate_all("els=>els.every(e=>e.dataset.countState==='done')")
        assert not errors,errors;page.close();print('PASS actual assembly, counter, focus, once-only and idle',width,height,flush=True)
    # Interrupted entrance settles cleanly rather than replaying or staying invisible.
    for action in ['scroll','motion','resize']:
        page,errors=w.setup_page(b,html)
        page.evaluate("document.querySelector('.wp-metrics').scrollIntoView({block:'center',behavior:'instant'})")
        page.wait_for_function("document.querySelector('.wp-metric').dataset.countState==='running'")
        if action=='scroll':page.evaluate('scrollTo(0,0)')
        elif action=='motion':page.evaluate("document.documentElement.dataset.motion='off';document.dispatchEvent(new Event('pp-motion-change'))")
        else:page.set_viewport_size({'width':1280,'height':800})
        page.wait_for_function(DONE,timeout=4000)
        assert page.locator('[data-wp-count]').all_text_contents()==VALUES
        assert page.locator('.wp-metric').evaluate_all("els=>els.every(e=>e.getAnimations().length===0 && getComputedStyle(e).opacity==='1')")
        assert not errors,errors;page.close();print('PASS interruption',action,flush=True)
    page,errors=w.setup_page(b,html,reduced='reduce')
    assert page.locator('[data-wp-count]').all_text_contents()==VALUES
    assert page.locator('.wp-metric').evaluate_all("els=>els.every(e=>e.dataset.countState==='done'&&e.getAnimations({subtree:true}).length===0)")
    assert not errors,errors;page.close();b.close();print('PASS reduced motion',flush=True)
