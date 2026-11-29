"""Full PHP markup, project CSS/modules, native dialog and real browser events.
Requires PHP CLI and Playwright. PHP markup and CSS are embedded, and real JS modules are loaded as data URLs.
Temporary image fixtures are removed; actual hero media is not required.
"""
import os, subprocess, mimetypes, json, struct, zlib, base64, re
from pathlib import Path
from urllib.parse import quote
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
MEDIA=ROOT/'assets/media/capabilities'
created=[]
def fixture(path, rgb):
    if path.exists(): return
    def chunk(name, payload): return struct.pack('>I',len(payload))+name+payload+struct.pack('>I',zlib.crc32(name+payload)&0xffffffff)
    w,h=640,420
    rows=b''.join(b'\0'+bytes(rgb)*w for _ in range(h))
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(rows))+chunk(b'IEND',b''));created.append(path)

def run():
    # Tests require empty fixture folders so no personal photographs are overwritten.
    if any(p.name!='.gitkeep' for p in (MEDIA/'wall-graphics').iterdir()):
        raise RuntimeError('Run against a clean checkout or empty wall-graphics fixture folder.')
    for name,rgb in [('Cover.PNG',(60,105,85)),('02 detail.png',(110,140,155)),('10.png',(155,100,80))]: fixture(MEDIA/'wall-graphics'/name,rgb)
    # Invalid SVG passes extension discovery but must fail safely at runtime.
    broken=MEDIA/'wall-graphics'/'03-broken.svg';broken.write_text('not svg');created.append(broken)
    def data(b,mime):
        if isinstance(b,str):b=b.encode()
        return 'data:'+mime+';base64,'+base64.b64encode(b).decode()
    html=subprocess.check_output(['php','index.php'],cwd=ROOT).decode()
    css='\n'.join((ROOT/'assets/css'/f).read_text() for f in ['fonts.css','main.css','beyond-design.css','kinetic-text.css','design-tokens.css','layout-system.css','why-partner.css','portfolio.css'])
    for f in (ROOT/'assets/fonts').glob('*.woff2'):css=css.replace('../fonts/'+f.name,data(f.read_bytes(),'font/woff2'))
    html=re.sub(r'<link\b[^>]*>','',html)
    html=re.sub(r'<script\b(?![^>]*type="application/json")[^>]*>.*?</script>','',html,flags=re.S)
    html=html.replace('</head>','<style>'+css+'</style></head>')
    for f in [*(ROOT/'assets/images').rglob('*.svg'),*created]:
        path='/'.join(quote(x,safe='') for x in f.relative_to(ROOT).parts)
        html=html.replace(path,data(f.read_bytes(),mimetypes.guess_type(f.name)[0] or 'image/png'))
    mods={}
    def module(name):
        if name not in mods:
            s=(ROOT/'assets/js'/name).read_text()
            s=re.sub(r"(['\"])\./([^'\"]+\.js)\1",lambda m:m[1]+module(m[2])+m[1],s)
            mods[name]=data(s,'text/javascript')
        return mods[name]
    def boot(page):
        page.set_content(html,wait_until='domcontentloaded');page.evaluate('document.fonts.ready')
        page.evaluate("""async ([controller,header,portfolio])=>{const n=document.querySelector('#hero-media-config');const cfg=JSON.parse(n.textContent);cfg.video.desktop=cfg.video.mobile=cfg.video.mobile_lite='data:video/mp4;base64,AAAA';n.textContent=JSON.stringify(cfg);document.body.classList.add('js');document.documentElement.dataset.entranceState='complete';const h=(await import(header)).initHeader();const hero=new (await import(controller)).HeroController(h);(await import(portfolio)).initPortfolio(hero);}""",[module('hero-controller.js'),module('header.js'),module('portfolio.js')])
        page.wait_for_function('window.__PP_HERO__');page.wait_for_timeout(350)
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE','/usr/bin/chromium'),args=['--no-sandbox'])
        for w,h in [(1920,1080),(1440,900),(1280,550),(1024,768),(768,1024),(390,844),(320,640)]:
            page=browser.new_page(viewport={'width':w,'height':h},has_touch=w<=1024,is_mobile=w<=1024,device_scale_factor=1)
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            boot(page)
            page.evaluate('__PP_HERO__.goToWork(false)');page.wait_for_timeout(250)
            geometry=page.evaluate('''()=>{const h=document.querySelector('.work-heading').getBoundingClientRect(),cards=[...document.querySelectorAll('.project-card')].map(e=>e.getBoundingClientRect()),header=document.querySelector('.header-shell').getBoundingClientRect();return {top:h.top,bottom:h.bottom,cardTop:Math.min(...cards.map(x=>x.top)),cardBottom:Math.max(...cards.map(x=>x.bottom)),header:header.bottom,overflow:document.documentElement.scrollWidth-innerWidth,y:scrollY}}''')
            assert geometry['overflow']<=1 and geometry['cardTop']>=geometry['bottom']+9 and geometry['cardBottom']<=h-10,geometry
            assert abs((geometry['top']-geometry['header'])-(h-geometry['cardBottom']))<3,geometry
            card=page.locator('.project-card').first;card.click();page.wait_for_function("document.querySelector('#project-dialog').open && document.querySelector('.portfolio-count').textContent.startsWith('01')");page.wait_for_timeout(1300)
            assert page.evaluate("!__PP_HERO__.stageScroll.active()")
            assert page.locator('#dialog-title').inner_text()=='Wall Graphics'
            d=page.locator('#project-dialog').bounding_box();assert d['x']>=-1 and d['x']+d['width']<=w+1 and d['y']>=-1,(w,d)
            if w<=1024:
                assert abs(d['y']+d['height']-h)<2,(w,d)
                assert page.locator('#project-dialog').evaluate('e=>getComputedStyle(e).backgroundColor')=='rgba(0, 0, 0, 0)'
            assert page.evaluate("getComputedStyle(document.querySelector('#dialog-image')).objectFit")=='contain'
            assert page.evaluate('document.querySelector(".portfolio-body").scrollWidth<=document.querySelector(".portfolio-body").clientWidth+1')
            page.mouse.move(w/2,h/2);page.mouse.wheel(0,900);page.wait_for_timeout(300)
            assert abs(page.evaluate('scrollY')-geometry['y'])<2,(w,geometry,page.evaluate('scrollY'))
            page.locator('.portfolio-thumbs [data-photo-index="1"]').click();page.wait_for_function("document.querySelector('.portfolio-count').textContent.startsWith('02')")
            page.wait_for_function("document.querySelector('.portfolio-thumbs [data-photo-index=\"2\"]').disabled")
            page.keyboard.press('ArrowRight');page.wait_for_function("document.querySelector('.portfolio-count').textContent.startsWith('03')")
            page.locator('[data-portfolio-mode=collection]').click();assert page.locator('.portfolio-collection button').count()==4
            page.locator('.portfolio-collection [data-photo-index="0"]').click();page.wait_for_function("document.querySelector('.portfolio-count').textContent.startsWith('01')")
            assert page.locator('.portfolio-shell').get_attribute('data-view')=='immersive'
            page.locator('.portfolio-zoom').click();assert page.locator('.portfolio-stage').get_attribute('data-zoomed') is not None
            assert page.locator('.portfolio-image-space').evaluate('e=>e.scrollWidth>e.clientWidth')
            page.locator('.portfolio-zoom').click();page.locator('[data-portfolio-mode=overview]').click()
            page.evaluate("document.documentElement.dataset.theme='dark'");page.wait_for_timeout(120)
            if os.getenv('PORTFOLIO_PREVIEW_DIR') and w in (1440,390):page.screenshot(path=str(Path(os.environ['PORTFOLIO_PREVIEW_DIR'])/f'phase05.0-modal-{w}.png'))
            stale = page.locator('.portfolio-thumbs [data-photo-index="1"] img').element_handle() if w==1440 else None
            page.keyboard.press('Escape');page.wait_for_function("!document.querySelector('#project-dialog').open && !document.documentElement.hasAttribute('data-portfolio-open')")
            assert abs(page.evaluate('scrollY')-geometry['y'])<2,(w,geometry,page.evaluate('scrollY'))
            assert page.evaluate("document.activeElement===document.querySelector('.project-card')")
            assert page.evaluate('__PP_HERO__.stageScroll.active()')
            if stale:
                # A delayed error from the prior opening must not affect the same project's new buttons.
                card.click()
                page.wait_for_function("document.querySelector('#project-dialog').open && document.querySelector('.portfolio-count').textContent.startsWith('01')")
                stale.evaluate("img=>img.dispatchEvent(new Event('error'))")
                assert page.locator('.portfolio-thumbs [data-photo-index="1"]').is_enabled()
                stale.dispose()
                page.keyboard.press('Escape')
                page.wait_for_function("!document.documentElement.hasAttribute('data-portfolio-open')")
            # Empty category retains its service description and hides unavailable views.
            page.locator('.project-card').nth(1).click();page.wait_for_timeout(550);assert page.locator('.portfolio-empty').is_visible()
            assert page.locator('[data-portfolio-mode=collection]').is_disabled()
            if w<=1024:
                grab=page.locator('.portfolio-grab').bounding_box();page.mouse.move(grab['x']+grab['width']/2,grab['y']+grab['height']/2);page.mouse.down();page.mouse.move(grab['x']+grab['width']/2,grab['y']+grab['height']/2+140,steps=8);page.mouse.up()
            else:page.locator('.dialog-close').click()
            page.wait_for_function("!document.querySelector('#project-dialog').open && !document.documentElement.hasAttribute('data-portfolio-open')")
            assert not errors,errors
            print('PASS gallery geometry, modal views, broken/empty images, zoom, scroll lock, focus, sheet dismissal',w,h,flush=True)
            page.close()
        page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce',has_touch=True,is_mobile=True)
        boot(page)
        page.locator('.project-card').first.click();page.wait_for_function("document.querySelector('#project-dialog').open")
        assert page.evaluate("document.querySelector('.portfolio-shell').getAnimations().length===0")
        page.keyboard.press('Escape');page.wait_for_function("!document.querySelector('#project-dialog').open")
        print('PASS reduced motion static gallery',flush=True);browser.close()
if __name__=='__main__':
    try:run()
    finally:
        for f in created:f.unlink(missing_ok=True)
