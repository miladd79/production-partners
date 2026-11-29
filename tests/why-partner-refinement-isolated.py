"""Phase 04.1.1 layout and icon regression checks in isolated Chromium."""
import importlib.util, os
from pathlib import Path
from playwright.sync_api import sync_playwright
p=Path(__file__).with_name('why-partner-isolated.py');spec=importlib.util.spec_from_file_location('wp',p);w=importlib.util.module_from_spec(spec);spec.loader.exec_module(w)
html=w.document(w.ROOT)
with sync_playwright() as s:
 opts={'args':['--no-sandbox']}
 if os.getenv('CHROMIUM_EXECUTABLE'): opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
 b=s.chromium.launch(**opts)
 for width,height in [(1920,1080),(1440,900),(1536,705),(1024,768),(768,1024),(390,844),(320,640)]:
  page,errs=w.setup_page(b,html,width,height,'reduce')
  for theme in ['light','dark']:
   page.evaluate('(t)=>document.documentElement.dataset.theme=t',theme)
   page.locator('.wp-metrics').scroll_into_view_if_needed()
   result=page.evaluate('''()=>[...document.querySelectorAll('.wp-metric')].map(e=>{const r=e.getBoundingClientRect(), n=e.querySelector('.wp-number-visual').getBoundingClientRect(),i=e.querySelector('.wp-metric-icon').getBoundingClientRect();return {w:r.width, overflow:e.scrollWidth-e.clientWidth, right:n.right-r.right, gap:n.left-i.right}})''')
   assert all(x['overflow']<=1 and x['right']<=-1 and x['gap']>=3 for x in result),(width,theme,result)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   assert page.locator('.wp-tab').evaluate_all('(els)=>els.every(e=>e.scrollWidth<=e.clientWidth+1 && e.getBoundingClientRect().right-e.querySelector(".wp-tab-arrow").getBoundingClientRect().right>=10)')
   assert page.locator('[data-wp-count]').all_text_contents()==['12','2,000','300','5']
   assert page.locator('.wp-title>span:last-child').evaluate('e=>getComputedStyle(e).color')==page.locator('.bd-title em').evaluate('e=>getComputedStyle(e).color')
   assert page.locator('.wp-metric-motion').first.evaluate('e=>getComputedStyle(e).animationName')=='none'
   page.locator('#wp-tab-install').click();assert page.locator('#wp-panel-install').is_visible();page.locator('#wp-tab-print').click()
  assert not errs,errs;page.close();print('PASS',width,height,flush=True)
 page,errs=w.setup_page(b,html)
 page.locator('.wp-metrics').scroll_into_view_if_needed();page.wait_for_function("document.querySelectorAll('[data-wp-icon-live]').length===4")
 page.wait_for_function("[...document.querySelectorAll('.wp-metric')].every(e=>e.dataset.countState==='done')",timeout=5000)
 card=page.locator('.wp-metric').first;card.hover();page.wait_for_timeout(400);assert card.locator('.wp-metric-hover').evaluate('e=>getComputedStyle(e).transform')!='none'
 page.evaluate("document.documentElement.dataset.motion='off';document.dispatchEvent(new Event('pp-motion-change'))")
 assert page.locator('[data-wp-icon-live]').count()==0;assert card.locator('.wp-metric-motion').evaluate('e=>getComputedStyle(e).animationName')=='none'
 page.evaluate("document.documentElement.dataset.motion='on';document.dispatchEvent(new Event('pp-motion-change'));window.scrollTo(0,0)");page.wait_for_function("document.querySelectorAll('[data-wp-icon-live]').length===0")
 assert not errs,errs;page.close();b.close();print('PASS count, hover, motion off, offscreen',flush=True)
