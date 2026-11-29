from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess,re,base64,os,shutil
root=Path(__file__).resolve().parents[1]
base_url=os.environ.get('BASE_URL')
html=None
js=None
if not base_url:
  php=shutil.which('php') or 'php'
  html=subprocess.check_output([php,'index.php'],cwd=root,text=True)
  html=html.replace('<link rel="stylesheet" href="assets/css/main.css">','<style>'+ (root/'assets/css/main.css').read_text()+'</style>')
  html=re.sub(r'<link rel="preload"[^>]+>','',html)
  html=re.sub(r'<script type="module"[^>]+></script>','',html)
  html=re.sub(r'<script src="assets/js/debug-boot.js"></script>','',html)
  html=re.sub(r'<link rel="stylesheet" href="assets/css/debug.css">','',html)
  for f in (root/'assets/images').glob('*.svg'):
      html=html.replace('assets/images/'+f.name,'data:image/svg+xml;base64,'+base64.b64encode(f.read_bytes()).decode())
  # Inline mode cannot load the WebGL Flip Tiles vendor graph; prefer BASE_URL for full coverage.
  js='\n'.join(re.sub(r'^import .*?;\s*','', (root/'assets/js'/f).read_text(),flags=re.M).replace('export ','') for f in ['math.js','hero-motion-config.js','header.js','hero-flip-tiles-adapter.js','hero-controller.js','hero-entrance.js','main.js'] if (root/'assets/js'/f).exists())
def load(page, script=True):
    if base_url:
        page.goto(base_url,wait_until='networkidle');return
    page.set_content(html,wait_until='load')
    if script:page.add_script_tag(content=js)

with sync_playwright() as p:
  launch_kwargs={'args':['--no-sandbox']}
  exe=os.environ.get('CHROMIUM_EXECUTABLE')
  if exe: launch_kwargs['executable_path']=exe
  else: launch_kwargs['channel']='chrome'
  browser=p.chromium.launch(**launch_kwargs)
  errors=[]
  for name,w,h,mobile,reduced in [('desktop',1440,900,False,'no-preference'),('mobile',390,844,True,'no-preference'),('reduced',1440,900,False,'reduce'),('short',844,390,True,'no-preference')]:
    page=browser.new_page(viewport={'width':w,'height':h},is_mobile=mobile,has_touch=mobile,reduced_motion=reduced)
    page.on('pageerror',lambda e:errors.append(str(e)))
    load(page);page.wait_for_timeout(200)
    print(name,page.locator('#hero-experience').get_attribute('class'),page.locator('#hero-experience').get_attribute('data-progress'), 'overflow',page.evaluate('document.documentElement.scrollWidth-innerWidth'))
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert page.locator('#hero-title').is_visible()
    assert page.locator('.hero-actions .button').is_visible()
    if name=='desktop' and base_url:
      page.wait_for_timeout(800)
      ft=page.evaluate("() => window.__PP_HERO__?.tiles?.getState?.() || null")
      print('flip tiles', ft)
      assert ft and ft.get('status') in ('running','skipped','error')
      if ft.get('status')=='running':
        before=ft.get('coverage') or 0
        page.mouse.move(180,420);page.wait_for_timeout(200)
        page.mouse.move(520,480);page.wait_for_timeout(200)
        page.mouse.move(900,360);page.wait_for_timeout(500)
        page.mouse.move(200,200);page.wait_for_timeout(400)
        after=page.evaluate("() => window.__PP_HERO__?.tiles?.getState?.()?.coverage || 0")
        print('coverage', before, '->', after)
        assert after >= before
        # Leave and confirm coverage does not drop
        page.mouse.move(0,0);page.wait_for_timeout(300)
        left=page.evaluate("() => window.__PP_HERO__?.tiles?.getState?.()?.coverage || 0")
        assert left >= after - 0.001

    if mobile and w<=800:
      page.locator('.menu-toggle').click();assert page.locator('#site-nav').is_visible();page.keyboard.press('Escape');assert not page.locator('#site-nav').is_visible()
    if name in ('desktop','mobile'):
      d=page.locator('#hero-experience').evaluate("e=>parseFloat(e.style.getPropertyValue('--scroll-distance'))")
      for value in [.14,.33,.50,.70,1]:
        page.evaluate('(y)=>scrollTo(0,y)',round(d*value));page.wait_for_timeout(110)
        print(' ',value,page.locator('#hero-experience').get_attribute('data-progress'),page.locator('.project-card').first.evaluate('e=>e.getBoundingClientRect().toJSON()'))

      assert page.locator('.project-card.is-ready').count()==5
      page.wait_for_timeout(400)
      assert page.locator('#site-header').get_attribute('data-header-theme')=='light'
      cta=page.locator('.header-cta').evaluate("e=>{const s=getComputedStyle(e);return {color:s.color,bg:s.backgroundColor}}")
      assert cta['color'] in ('rgb(255, 255, 255)','rgb(255,255,255)'),cta
      assert page.locator('.project-card').last.evaluate('e=>e.getBoundingClientRect().bottom<=innerHeight')

      page.evaluate('scrollTo(0,0)');page.wait_for_timeout(120);assert page.locator('#hero-experience').get_attribute('data-progress')=='0.000'
    page.locator('.hero-actions .text-link').click();page.wait_for_timeout(150)
    assert page.locator('#work-title').is_visible()
    assert page.locator('.project-card').first.is_visible()
    page.locator('.project-card').first.click();assert page.locator('#project-dialog').is_visible();page.keyboard.press('Escape');assert not page.locator('#project-dialog').is_visible()
    page.close()
  page=browser.new_page(viewport={'width':390,'height':844},java_script_enabled=False);load(page,False);assert page.locator('#site-nav').is_visible();assert page.locator('.project-card').count()==5;page.close()
  assert not errors,errors
  browser.close();print('Browser checks passed')
