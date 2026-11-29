"""Phase 02.8: actual PHP markup/CSS and JS, in an isolated Chromium document.
No HTTP or network needed. Run with CHROMIUM_EXECUTABLE if necessary.
PREVIEW_DIR optionally saves actual rendered screenshots (demo project images).
"""
import importlib.util, os, re
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('bd',ROOT/'tests/beyond-design-isolated.py')
bd=importlib.util.module_from_spec(spec);spec.loader.exec_module(bd)
mods={}
def module(name):
    if name not in mods:
        text=(ROOT/'assets/js'/name).read_text()
        text=re.sub(r"(['\"])\./([^'\"]+\.js)\1",lambda m:m[1]+module(m[2])+m[1],text)
        mods[name]=bd.data(text,'text/javascript')
    return mods[name]
boot=(ROOT/'assets/js/theme-boot.js').read_text()
script=bd.SCRIPT
html=bd.document()
for f in (ROOT/'assets/media/hero').glob('*.webp'):
    html=html.replace(f.relative_to(ROOT).as_posix(),bd.data(f.read_bytes(),'image/webp'))
rects='''()=>{let r=s=>{const b=document.querySelector(s).getBoundingClientRect();return [b.left,b.right,b.width,b.height]};return {head:r('.work-heading'),bd:r('.bd-shell'),partner:r('.bd-partner'),cards:[...document.querySelectorAll('.project-card')].map(e=>{let r=e.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom]}),header:r('.header-shell'),actions:r('.header-actions'),brand:r('.brand'),overflow:document.documentElement.scrollWidth-innerWidth}}'''
with sync_playwright() as p:
    opts={'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_EXECUTABLE'):opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
    browser=p.chromium.launch(**opts)
    for w,h in [(1920,1080),(1440,900),(1536,705),(1280,550),(768,1024),(390,844),(320,640)]:
        if os.getenv('TEST_WIDTHS') and str(w) not in os.environ['TEST_WIDTHS'].split(','): continue
        page=browser.new_page(viewport={'width':w,'height':h},color_scheme='light');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(html,wait_until='domcontentloaded');page.evaluate('document.fonts.ready')
        # Isolated about:blank has no real origin storage. Mock only storage for persistence tests.
        page.evaluate('''()=>{const m=new Map;Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v))}})}''')
        page.add_script_tag(content=boot);page.add_script_tag(type='module',content=(ROOT/'assets/js/theme.js').read_text());page.wait_for_function("!document.querySelector('.theme-toggle').disabled")
        page.evaluate('''async ([controller,header])=>{const n=document.querySelector('#hero-media-config');const cfg=JSON.parse(n.textContent);cfg.video.desktop=cfg.video.mobile=cfg.video.mobile_lite='data:video/mp4;base64,AAAA';n.textContent=JSON.stringify(cfg);document.body.classList.add('js');document.documentElement.dataset.entranceState='complete';const h=(await import(header)).initHeader();new (await import(controller)).HeroController(h);}''',[module('hero-controller.js'),module('header.js')])
        page.wait_for_function('window.__PP_HERO__?.motion');page.wait_for_timeout(250)
        page.evaluate('scrollTo(0,window.__PP_HERO__.distance)');page.wait_for_function('window.__PP_HERO__.progress>=.999');page.wait_for_timeout(150)
        info=page.evaluate(rects); expected=min(1360,w-2*max(20,min(64,w*.04)))
        assert abs(info['head'][2]-expected)<2 and abs(info['head'][0]-info['bd'][0])<1 and abs(info['bd'][2]-info['partner'][2])<1,info
        assert abs(min(c[0] for c in info['cards'])-info['head'][0])<1 and abs(max(c[1] for c in info['cards'])-info['head'][1])<1,info
        assert max(c[3] for c in info['cards'])<=h+1 and min(c[2] for c in info['cards'])>=page.locator('.work-heading').bounding_box()['y']+page.locator('.work-heading').bounding_box()['height']-1,info
        assert info['overflow']<=1 and info['actions'][0]>=info['brand'][1]-1 and info['actions'][1]<=info['header'][1],info
        page.locator('.theme-toggle').click();page.wait_for_function("document.documentElement.dataset.theme==='dark'")
        assert page.locator('.theme-toggle').get_attribute('aria-pressed')=='true'
        assert page.locator('.motion-skip').evaluate("e=>e.getBoundingClientRect().bottom<=0 || getComputedStyle(e).clipPath!=='none'")
        assert page.evaluate("getComputedStyle(document.querySelector('#hero-stage')).backgroundColor") in ['color(srgb 0.0901961 0.113725 0.101961)','rgb(23, 29, 26)'],page.evaluate("getComputedStyle(document.querySelector('#hero-stage')).backgroundColor")
        assert page.evaluate("localStorage.getItem('pp-theme')")=='dark'
        page.add_script_tag(content=boot);assert page.locator('html').get_attribute('data-theme')=='dark'
        assert page.evaluate(rects)==info,(info,page.evaluate(rects))
        assert page.evaluate("getComputedStyle(document.querySelector('.header-shell')).backgroundColor") == 'rgba(31, 42, 36, 0.96)'
        assert page.evaluate("getComputedStyle(document.querySelector('.header-shell')).color") == 'rgb(241, 242, 235)'
        page.wait_for_timeout(400)
        if os.getenv('PREVIEW_DIR') and w==1440: page.screenshot(path=str(Path(os.environ['PREVIEW_DIR'])/'phase02.8-gallery-dark.png'))
        page.locator('.theme-toggle').press('Space');page.wait_for_function("document.documentElement.dataset.theme==='light'")
        page.wait_for_timeout(400)
        if os.getenv('PREVIEW_DIR') and w==1440: page.screenshot(path=str(Path(os.environ['PREVIEW_DIR'])/'phase02.8-gallery-light.png'))
        page.add_script_tag(type='module',content=script);page.evaluate("document.querySelector('.bd-title').scrollIntoView({block:'center',behavior:'instant'})")
        page.locator('.theme-toggle').click();page.wait_for_function("document.documentElement.dataset.theme==='dark'")
        assert page.locator('.bd-title-line').count()==3
        assert page.locator('.bd-mist-stop,.bd-mist-canvas').count()==0
        page.locator('.motion-preference').click();page.wait_for_function("document.documentElement.dataset.motion==='off'")
        assert page.locator('.bd-mist-canvas').count()==0
        assert page.evaluate("getComputedStyle(document.querySelector('.bd-reflection')).animationPlayState")=='paused'
        # Return to section and capture resting original rather than a transitional image.
        page.evaluate("document.querySelector('.bd').scrollIntoView({block:'start'})")
        page.wait_for_timeout(250)
        if os.getenv('PREVIEW_DIR') and w in (1440,390):
            page.locator('.bd').screenshot(path=str(Path(os.environ['PREVIEW_DIR'])/f'phase02.8-beyond-dark-{w}.png'))
            page.locator('.theme-toggle').click();page.wait_for_timeout(300)
            page.locator('.bd').screenshot(path=str(Path(os.environ['PREVIEW_DIR'])/f'phase02.8-beyond-light-{w}.png'))
        page.locator('.motion-preference').click();page.wait_for_function("document.documentElement.dataset.motion==='on'")
        page.evaluate("document.querySelector('.bd-title').scrollIntoView({block:'center'})")
        assert page.locator('.bd-title-line').count()==3
        assert not errors,errors
        print('PASS',w,h,'rail',round(info['head'][2],2),'both themes, gallery geometry, motion preference, stable header, editorial heading',flush=True)
        page.close()
    # Static gallery/reduced-motion path, system preference and actual mobile menu.
    page=browser.new_page(viewport={'width':390,'height':844},color_scheme='dark',reduced_motion='reduce')
    page.set_content(html);page.evaluate('document.fonts.ready');page.add_script_tag(content=boot)
    assert page.locator('html').get_attribute('data-theme')=='dark'
    page.add_script_tag(type='module',content=(ROOT/'assets/js/theme.js').read_text())
    page.wait_for_function("!document.querySelector('.theme-toggle').disabled")
    page.evaluate('document.body.classList.add("js")')
    page.evaluate('''async url=>{window.hdr=(await import(url)).initHeader();hdr.setTheme('light')}''',module('header.js'))
    page.locator('.menu-toggle').click();assert page.locator('.site-nav').is_visible()
    assert page.locator('.site-nav').evaluate('e=>getComputedStyle(e).backgroundColor')=='rgb(34, 44, 38)'
    page.locator('.menu-toggle').click()
    info=page.evaluate(rects);assert abs(info['head'][0]-info['bd'][0])<1 and abs(info['head'][2]-info['bd'][2])<1,info
    page.locator('.theme-toggle').click();assert page.locator('html').get_attribute('data-theme')=='light'
    assert page.locator('.theme-toggle .theme-sun').evaluate('e=>getComputedStyle(e).transitionDuration')=='0s'
    page.evaluate("document.querySelector('#project-dialog').showModal()")
    assert page.locator('.portfolio-shell').evaluate('e=>getComputedStyle(e).backgroundColor')=='rgb(243, 241, 235)'
    page.evaluate("document.querySelector('#project-dialog').close()")
    page.close();browser.close()
    print('PASS static gallery, system dark default, mobile menu, reduced-motion icon, dialog colours',flush=True)
