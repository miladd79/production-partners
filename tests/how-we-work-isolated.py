"""Isolated browser QA. Requires PHP and Python Playwright/Chromium."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os, shutil, subprocess, base64, re
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
FIXTURE='''<?php function e($v): string {return htmlspecialchars((string)$v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');} ?>
<!doctype html><html lang="en-CA" data-theme="light" data-motion="on"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="assets/css/fonts.css"><link rel="stylesheet" href="assets/css/design-tokens.css"><link rel="stylesheet" href="assets/css/kinetic-text.css"><link rel="stylesheet" href="assets/css/how-we-work.css">
<style>*{box-sizing:border-box}body{margin:0;font-family:var(--font-body,Arial);background:var(--paper);color:var(--ink)}:root{--header:72px;--font-display:'Space Grotesk',Arial,sans-serif;--font-body:'Manrope',Arial,sans-serif}.tail{height:110vh}</style>
<script type="module" src="assets/js/how-we-work.js"></script></head><body><?php require __DIR__.'/components/how-we-work.php'; ?><div class="tail"></div><dialog><p>Portfolio fixture</p></dialog></body></html>'''
def main():
 with TemporaryDirectory() as tmp:
  td=Path(tmp)
  for p in ['components/how-we-work.php','assets/css/how-we-work.css','assets/css/design-tokens.css','assets/css/kinetic-text.css','assets/css/fonts.css','assets/js/how-we-work.js','assets/js/kinetic-text.js']:
   (td/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/p,td/p)
  shutil.copytree(ROOT/'assets/media/how-we-work',td/'assets/media/how-we-work')
  if (ROOT/'assets/fonts').exists():shutil.copytree(ROOT/'assets/fonts',td/'assets/fonts')
  (td/'index.php').write_text(FIXTURE,encoding='utf-8')
  html=subprocess.check_output(['php',str(td/'index.php')],text=True)
  # Inline the real isolated resources so the QA does not depend on a port or network.
  def inline_css(m):
   css=(td/m.group(1)).read_text(encoding='utf-8')
   return '<style>'+css+'</style>'
  html=re.sub(r'<link rel="stylesheet" href="([^"]+)">',inline_css,html)
  html=re.sub(r'src="(assets/media/how-we-work/[^"]+\.webp)"',lambda m:'src="data:image/webp;base64,'+base64.b64encode((td/m.group(1)).read_bytes()).decode()+'"',html)
  kinetic=(td/'assets/js/kinetic-text.js').read_text(encoding='utf-8')
  module=(td/'assets/js/how-we-work.js').read_text(encoding='utf-8').replace("import { initKineticText } from './kinetic-text.js';",'')
  html=html.replace('<script type="module" src="assets/js/how-we-work.js"></script>','<script type="module">'+kinetic+'\n'+module+'</script>')
  if '<script type="module">' not in html:raise AssertionError('missing inline module')
  with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or shutil.which('chromium') or None,args=['--no-sandbox'])
    for w,h,touch,cols in [(320,700,False,4),(390,844,True,4),(768,1024,True,4),(1024,768,False,4),(1194,834,True,4),(1366,1024,True,4),(1440,900,False,4),(1920,1080,False,4)]:
     ctx=browser.new_context(viewport={'width':w,'height':h},has_touch=touch,reduced_motion='reduce');page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(html,wait_until="load")
     page.locator('.hww-step').last.scroll_into_view_if_needed();page.wait_for_function("[...document.querySelectorAll('.hww img')].every(i=>i.complete&&i.naturalWidth===960)")
     for theme in ['light','dark']:
      page.evaluate('(theme)=>document.documentElement.dataset.theme=theme',theme)
      assert page.locator('.hww-step').count()==4
      assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,theme,'overflow')
      assert page.locator('.hww-board').evaluate('(e)=>getComputedStyle(e).gridTemplateColumns.split(" ").length')==cols,(w,theme,'columns')
      assert page.locator('[data-hww-active]').count()==0
      compact=w<=1024 or (touch and w<=1366)
      board=page.locator('.hww-board')
      assert page.locator('.hww-scroll-nav').is_visible()==compact,(w,theme,'controls')
      assert board.evaluate('(e)=>e.scrollWidth>e.clientWidth')==compact,(w,theme,'horizontal scroll')
      assert board.evaluate('(e)=>new Set([...e.children].map(c=>c.offsetTop)).size')==1
      if compact:
       ratio=board.evaluate('(e)=>e.clientWidth/e.firstElementChild.getBoundingClientRect().width')
       expected=1.15 if w<=440 else 1.25 if w<=600 else 2.2 if w<=1024 else 3.2
       assert abs(ratio-expected)<.06,(w,ratio,expected)
     assert not errors,errors
     if w==1440 and os.getenv('HWW_SCREENSHOTS'):
      page.evaluate('scrollTo(0,0)');page.locator('.hww').screenshot(path=str(Path(os.environ['HWW_SCREENSHOTS'])/'phase07-dark.png'));page.evaluate("document.documentElement.dataset.theme='light'");page.locator('.hww').screenshot(path=str(Path(os.environ['HWW_SCREENSHOTS'])/'phase07-light.png'))
     ctx.close();print(f'PASS {w}x{h}, touch={touch}, light/dark, {cols} columns, images decoded, reduced motion',flush=True)
    page=browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.clock.install();page.set_content(html,wait_until="load");page.wait_for_selector('[data-hww-active]',state='attached')
    def current():return page.locator('[data-hww-active]').get_attribute('data-hww-step') if page.locator('[data-hww-active]').count() else None
    assert current()=='0'
    # Regression: inspect the real CSS animation at all extrema, not just CSS strings.
    # Each node is active in turn; the normal scheduler remains responsible for activation.
    def assert_pulse_bounds():
     node=page.locator('[data-hww-active] .hww-rail>span')
     result=node.evaluate("""n=>{
       const a=n.getAnimations({subtree:true}).find(a=>a.animationName==='hww-node');
       if(!a) throw Error('Missing independent halo animation');
       const samples=[];
       a.pause();
       for(const t of [0,300,600,900,1200,1800,2399]){
         a.currentTime=t;
         const s=getComputedStyle(n,'::before'), m=new DOMMatrix(s.transform);
         const r=n.getBoundingClientRect(), rail=n.parentElement.getBoundingClientRect();
         const art=n.closest('.hww-art').getBoundingClientRect();
         const radius=parseFloat(s.width)*m.a/2, cy=r.y+r.height/2;
         samples.push({diameter:2*radius, top:cy-radius-rail.top,
           bottom:rail.bottom-cy-radius, artBottom:art.bottom-cy-radius, core:r.width});
       }
       a.currentTime=0; a.play();
       return samples;
     }""")
     for sample in result:
      assert sample['diameter']<=36.01 and sample['top']>=1.9 and sample['bottom']>=1.9 and sample['artBottom']>=1.9 and sample['core']==8,sample
    assert_pulse_bounds()
    for delay,expected in [(3100,'1'),(4000,'2'),(3000,'3'),(4000,None),(2000,'0')]:
     page.clock.run_for(delay);assert current()==expected,(delay,expected,current())
     if expected is not None:assert_pulse_bounds()
    page.evaluate("document.documentElement.dataset.motion='off';document.dispatchEvent(new Event('pp-motion-change'))");assert current() is None;page.clock.run_for(5000);assert current() is None
    page.evaluate("document.documentElement.dataset.motion='on';document.dispatchEvent(new Event('pp-motion-change'))");assert current()=='0'
    page.evaluate("document.documentElement.setAttribute('data-portfolio-open','');document.dispatchEvent(new Event('pp-portfolio-change'))");assert current() is None
    page.evaluate("document.documentElement.removeAttribute('data-portfolio-open');document.dispatchEvent(new Event('pp-portfolio-change'))");assert current()=='0'
    page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))");assert current() is None
    page.evaluate("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))");assert current()=='0'
    page.evaluate("document.querySelector('dialog').showModal()");page.wait_for_function("!document.querySelector('[data-hww-active]')")
    page.evaluate("document.querySelector('dialog').close()");page.wait_for_selector('[data-hww-active]',state='attached')
    page.evaluate('scrollTo(0,document.body.scrollHeight)');page.wait_for_function("!document.querySelector('[data-hww-active]')")
    page.evaluate('scrollTo(0,0)');page.wait_for_selector('[data-hww-active]',state='attached');assert not errors,errors
    print('PASS sequence, motion preference, simulated document visibility, portfolio, native dialog, offscreen/re-entry',flush=True)
    mobile=browser.new_page(viewport={'width':390,'height':844},has_touch=True)
    mobile.set_content(html,wait_until='load')
    mobile.locator('[data-hww-go="2"]').click()
    mobile.wait_for_function("document.querySelector('[data-hww-active]')?.dataset.hwwStep==='2'",timeout=12000)
    assert mobile.locator('[data-hww-active]').count()==1
    assert mobile.locator('[data-hww-count]').inner_text()=='03 / 04'
    mobile.locator('[data-hww-next]').click()
    mobile.wait_for_function("document.querySelector('[data-hww-active]')?.dataset.hwwStep==='3'")
    assert mobile.locator('[data-hww-next]').is_disabled()
    mobile.evaluate("document.documentElement.dataset.motion='off';document.dispatchEvent(new Event('pp-motion-change'))")
    assert mobile.locator('[data-hww-active]').count()==0
    mobile.locator('.hww-board').focus();mobile.keyboard.press('Home')
    mobile.wait_for_function("document.querySelector('.hww-board').scrollLeft<=1")
    assert mobile.locator('[data-hww-prev]').is_disabled()
    mobile.evaluate("document.documentElement.dataset.motion='on';document.dispatchEvent(new Event('pp-motion-change'))")
    mobile.locator('.hww-art').first.scroll_into_view_if_needed()
    mobile.wait_for_function("document.querySelector('[data-hww-active]')?.dataset.hwwStep==='0'")
    mobile.evaluate("const b=document.querySelector('.hww-board');b.scrollLeft=b.scrollWidth-b.clientWidth")
    mobile.wait_for_function("document.querySelector('[data-hww-active]')?.dataset.hwwStep==='3'")
    assert mobile.locator('[data-hww-count]').inner_text()=='04 / 04'
    mobile.close();print('PASS mobile controls, keyboard, native scrolling and motion guard',flush=True)
    tablet=browser.new_page(viewport={'width':1194,'height':834},has_touch=True,reduced_motion='reduce')
    tablet.set_content(html,wait_until='load')
    for i in [3,2,1,0]:
     tablet.locator(f'[data-hww-go="{i}"]').click()
     tablet.wait_for_timeout(250)
     assert tablet.locator('[aria-current="step"]').get_attribute('data-hww-go')==str(i)
     assert tablet.locator('[data-hww-active]').count()==0
    tablet.set_viewport_size({'width':1440,'height':900})
    tablet.wait_for_function("document.querySelector('.hww-scroll-nav').hidden")
    assert tablet.locator('.hww-board').evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    tablet.close();print('PASS tablet clamped selection, reduced motion and desktop resize',flush=True)
    ctx=browser.new_context(java_script_enabled=False,viewport={'width':390,'height':844});page=ctx.new_page();page.set_content(html,wait_until="load")
    assert page.locator('.hww-copy h3').count()==4;assert all(el.is_visible() for el in page.locator('.hww-copy p').all());ctx.close();print('PASS no-JS content',flush=True);browser.close()
if __name__=='__main__':main()
