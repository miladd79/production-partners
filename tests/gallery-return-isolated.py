"""Phase 03.1: centered gallery, native stacking, depth effects and actual wheel/touch input.
Requires PHP CLI, Playwright and Chromium. No HTTP server needed.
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
        s=(ROOT/'assets/js'/name).read_text()
        s=re.sub(r"(['\"])\./([^'\"]+\.js)\1",lambda m:m[1]+module(m[2])+m[1],s)
        mods[name]=bd.data(s,'text/javascript')
    return mods[name]
html=bd.document()
for f in (ROOT/'assets/media/hero').glob('*.webp'):
    html=html.replace(f.relative_to(ROOT).as_posix(),bd.data(f.read_bytes(),'image/webp'))
with sync_playwright() as p:
    opts={'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_EXECUTABLE'):opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
    browser=p.chromium.launch(**opts)
    for w,h in [(1920,1080),(1440,900),(1774,831),(1536,705),(1280,550),(768,1024),(390,844),(320,640)]:
        page=browser.new_page(viewport={'width':w,'height':h},has_touch=w<=800,is_mobile=w<=800)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(html,wait_until='domcontentloaded');page.evaluate('document.fonts.ready')
        page.evaluate('''async ([controller,header])=>{const n=document.querySelector('#hero-media-config');const cfg=JSON.parse(n.textContent);cfg.video.desktop=cfg.video.mobile=cfg.video.mobile_lite='data:video/mp4;base64,AAAA';n.textContent=JSON.stringify(cfg);document.body.classList.add('js');document.documentElement.dataset.entranceState='complete';const h=(await import(header)).initHeader();new (await import(controller)).HeroController(h);}''',[module('hero-controller.js'),module('header.js')])
        page.wait_for_function('window.__PP_HERO__?.motion');page.wait_for_timeout(220)
        page.evaluate('window.__PP_HERO__.goToWork(false)');page.wait_for_function('window.__PP_HERO__.progress>=.999');page.wait_for_timeout(200)
        info=page.evaluate('''()=>{let r=s=>document.querySelector(s).getBoundingClientRect();let cards=[...document.querySelectorAll('.project-card')].map(e=>e.getBoundingClientRect());return {top:r('.work-heading').top,header:r('.header-shell').bottom,headingBottom:r('.work-heading').bottom,cardTop:Math.min(...cards.map(r=>r.top)),cardBottom:Math.max(...cards.map(r=>r.bottom)),height:cards[0].height,rail:r('.work-heading').width,bd:r('.bd-shell').width,overflow:document.documentElement.scrollWidth-innerWidth,stage:window.__PP_HERO__.h}}''')
        assert info['top']-info['header']>=15,info
        assert info['cardTop']>=info['headingBottom']+10,info
        assert info['cardBottom']<=info['stage']-15,info
        assert abs((info['top']-info['header'])-(info['stage']-info['cardBottom']))<=1.5,info
        assert abs(info['rail']-info['bd'])<1 and info['overflow']<=1,info
        if w>800:assert info['height']<=min(info['stage']*.6,560)+1,info
        page.evaluate("document.activeElement.blur(); document.documentElement.dataset.theme='dark'");page.wait_for_timeout(500)
        if os.getenv('PREVIEW_DIR') and w in (1440,390):page.screenshot(path=str(Path(os.environ['PREVIEW_DIR'])/f'phase03.1-gallery-dark-{w}.png'))
        assert not errors,errors
        print('PASS centered geometry',w,h,info,flush=True)
        # At the gallery stop the next section is just below the viewport.
        # Native scrolling must move only the opaque next section, not the cards.
        probe = """()=>{let q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect();let hero=__PP_HERO__;let bd=r('.bd');return {y:scrollY,p:hero.progress,d:hero.distance,h:hero.h,overlap:hero.galleryOverlap,stage:r('.hero-stage').top,card:r('.project-card').top,cardTransform:q('.project-card').style.transform,workFilter:getComputedStyle(q('.work')).filter,workOpacity:Number(getComputedStyle(q('.work')).opacity),workTransform:getComputedStyle(q('.work')).transform,shellFilter:getComputedStyle(q('.bd-shell')).filter,shellOpacity:Number(getComputedStyle(q('.bd-shell')).opacity),shellTransform:getComputedStyle(q('.bd-shell')).transform,bd:bd.top,bdBottom:bd.bottom,trackBottom:r('.hero-experience').bottom,trackTop:r('.hero-experience').top,background:getComputedStyle(q('.bd')).backgroundColor,paper:getComputedStyle(document.body).backgroundColor,covered:!!document.elementFromPoint(innerWidth/2,innerHeight*.8)?.closest('.bd'),header:!!document.elementFromPoint(innerWidth/2,r('.header-shell').top+r('.header-shell').height/2)?.closest('#site-header')}}"""
        start=page.evaluate(probe)
        assert abs(start['bd']-h)<=1 and abs(start['stage'])<=1 and start['p']>=.999,start
        assert abs(start['trackBottom']-(h+start['overlap']))<=1,start
        assert start['workFilter']=='none' and start['workOpacity']==1 and start['workTransform']=='none',start
        assert start['shellFilter']=='none' and start['shellOpacity']==1,start
        page.evaluate('scrollTo(0,Math.ceil(__PP_HERO__.distance)+__PP_HERO__.galleryOverlap*.25)')
        page.wait_for_function("+getComputedStyle(document.querySelector('.work')).opacity < .86")
        quarter=page.evaluate(probe)
        assert .82<quarter['workOpacity']<.86 and 0<quarter['shellOpacity']<.6,quarter
        assert quarter['shellFilter']!='none' and quarter['shellTransform']!='none',quarter
        half=start['overlap']/2
        page.evaluate('(offset)=>scrollTo(0,Math.ceil(__PP_HERO__.distance)+offset)',half)
        page.wait_for_function("+getComputedStyle(document.querySelector('.work')).opacity < .68")
        mid=page.evaluate(probe)
        assert abs(mid['bd']-(h-half))<=1.5 and abs(mid['stage'])<=1 and mid['cardTransform']==start['cardTransform'],mid
        assert mid['covered'] and mid['header'] and mid['p']>=.999,mid
        assert mid['background']==mid['paper'],mid
        blur=lambda r:float(r['workFilter'].removeprefix('blur(').removesuffix('px)'))
        limit=4 if w<=800 else 8
        assert abs(blur(mid)-limit*.5)<.04 and abs(mid['workOpacity']-.675)<.004,mid
        assert blur(quarter)<blur(mid) and quarter['workOpacity']>mid['workOpacity'] and quarter['shellOpacity']<mid['shellOpacity'],(quarter,mid)
        assert mid['workTransform']!='none',mid
        page.evaluate("document.documentElement.dataset.motion='off';document.dispatchEvent(new Event('pp-motion-change'))")
        page.wait_for_timeout(100);off=page.evaluate(probe)
        assert off['workFilter']=='none' and off['workOpacity']==1 and off['shellFilter']=='none' and off['shellOpacity']==1,off
        page.evaluate("document.documentElement.dataset.motion='on';document.dispatchEvent(new Event('pp-motion-change'))")
        page.wait_for_function("getComputedStyle(document.querySelector('.work')).filter !== 'none'")
        resumed=page.evaluate(probe)
        assert abs(blur(resumed)-blur(mid))<.04,resumed
        if os.getenv('PREVIEW_DIR') and w in (1440,390):
            page.screenshot(path=str(Path(os.environ['PREVIEW_DIR'])/f'phase03.1-stack-dark-{w}.png'))
        # A fully covered gallery may not be the click target.
        page.evaluate('scrollTo(0,Math.ceil(__PP_HERO__.distance)+__PP_HERO__.galleryOverlap)')
        page.wait_for_function("+getComputedStyle(document.querySelector('.work')).opacity < .36")
        end=page.evaluate(probe)
        assert abs(end['bd']-(h-start['overlap']))<=1.5 and end['p']>=.999,end
        if start['overlap']>=h-1:assert end['covered'] and end['header'],end
        assert abs(blur(end)-limit)<.04 and abs(end['workOpacity']-.35)<.004,end
        assert end['shellFilter']=='none' and end['shellOpacity']==1 and end['shellTransform']=='none',end
        if start['overlap']==h:
            page.evaluate('scrollBy(0,2)')
            page.wait_for_function("getComputedStyle(document.querySelector('.work')).filter === 'none'")
        # Native reverse reveals the same fixed cards at the same positions.
        page.evaluate('(offset)=>scrollTo(0,Math.ceil(__PP_HERO__.distance)+offset)',half)
        page.wait_for_function("Math.abs(+getComputedStyle(document.querySelector('.work')).opacity-.675)<.004")
        reverse=page.evaluate(probe)
        assert abs(reverse['stage'])<=1 and reverse['cardTransform']==start['cardTransform'] and abs(reverse['bd']-mid['bd'])<=1,reverse
        # Focusing an obscured card reveals it rather than tabbing behind the overlay.
        page.evaluate("document.querySelector('.project-card:last-child').focus({preventScroll:true})")
        page.wait_for_timeout(120);focused=page.evaluate(probe)
        assert abs(focused['y']-focused['d'])<=1,focused
        assert focused['workFilter']=='none' and focused['workOpacity']==1 and focused['workTransform']=='none',focused
        assert abs(blur(reverse)-blur(mid))<.04 and abs(reverse['workOpacity']-mid['workOpacity'])<.004,reverse
        page.evaluate('document.activeElement.blur()')
        # Confirm light mode opacity too.
        page.evaluate("document.documentElement.dataset.theme='light';scrollTo(0,Math.ceil(__PP_HERO__.distance)+__PP_HERO__.galleryOverlap/2)")
        page.wait_for_function("Math.abs(+getComputedStyle(document.querySelector('.work')).opacity-.675)<.004")
        light=page.evaluate(probe)
        assert light['covered'] and light['header'] and light['background']==light['paper'],light
        assert abs(blur(light)-blur(mid))<.04,light
        if os.getenv('PREVIEW_DIR') and w==1440:
            page.screenshot(path=str(Path(os.environ['PREVIEW_DIR'])/'phase03.1-stack-light-1440.png'))
        print('PASS depth, sticky overlay, motion preference, reverse, focus and both themes',w,h,flush=True)
        if w==1440:
            # One ordinary wheel event at the settled gallery must cover the
            # gallery completely, without requiring further input.
            page.evaluate('__PP_HERO__.goToWork(false)');page.wait_for_timeout(350)
            page.mouse.move(600,400);page.mouse.wheel(0,90)
            page.wait_for_function('!__PP_HERO__.stageScroll.getDiagnostics().running && scrollY>=Math.ceil(__PP_HERO__.distance)+__PP_HERO__.galleryOverlap-1',timeout=3500)
            assert abs(page.evaluate('scrollY-Math.ceil(__PP_HERO__.distance)-__PP_HERO__.galleryOverlap'))<=1
            assert page.evaluate(probe)['covered']
            print('PASS one wheel event completes forward stacking',flush=True)
            # Wheel bursts returning from below must stop at the gallery, not at rotated cards.
            page.evaluate('scrollTo(0,Math.ceil(__PP_HERO__.distance)+__PP_HERO__.galleryOverlap+240)');page.wait_for_timeout(350);page.mouse.move(600,400)
            for _ in range(35):page.mouse.wheel(0,-90);page.wait_for_timeout(40)
            page.wait_for_function('!__PP_HERO__.stageScroll.getDiagnostics().running');assert page.evaluate('Math.abs(scrollY-Math.ceil(__PP_HERO__.distance))<=1')
            page.wait_for_timeout(350);page.mouse.wheel(0,-100)
            page.wait_for_function('!__PP_HERO__.stageScroll.getDiagnostics().running && __PP_HERO__.progress<.75');assert page.evaluate('__PP_HERO__.progress>=.735')
            assert page.locator('.work').evaluate('e=>getComputedStyle(e).filter')=='none'
            print('PASS wheel burst returns to gallery; fresh gesture enters four cards',flush=True)
        if w==390:
            page.evaluate('scrollTo(0,Math.ceil(__PP_HERO__.distance)+280)');page.wait_for_timeout(350)
            c=page.context.new_cdp_session(page)
            def touch(typ,yy=None): c.send('Input.dispatchTouchEvent',{'type':typ,'touchPoints':[] if yy is None else [{'x':180,'y':yy,'id':0}]})
            touch('touchStart',120)
            for i in range(1,14):touch('touchMove',120+i*48);page.wait_for_timeout(18)
            touch('touchEnd');page.wait_for_timeout(650)
            assert page.evaluate('Math.abs(scrollY-Math.ceil(__PP_HERO__.distance))<=1'),page.evaluate('[scrollY,__PP_HERO__.distance,__PP_HERO__.stageScroll.getDiagnostics()]')
            # New swipe on gallery may reverse into four cards.
            touch('touchStart',120)
            for i in range(1,10):touch('touchMove',120+i*50);page.wait_for_timeout(20)
            touch('touchEnd');page.wait_for_function('!__PP_HERO__.stageScroll.getDiagnostics().running && __PP_HERO__.progress<.75')
            assert page.evaluate('__PP_HERO__.progress>=.735')
            assert page.locator('.work').evaluate('e=>getComputedStyle(e).filter')=='none'
            print('PASS native touch from next section + fresh reverse swipe',flush=True)
            page.evaluate('__PP_HERO__.goToWork(false)');page.wait_for_timeout(350)
            touch('touchStart',650)
            for i in range(1,5):touch('touchMove',650-i*35);page.wait_for_timeout(20)
            touch('touchEnd')
            page.wait_for_function('!__PP_HERO__.stageScroll.getDiagnostics().running && scrollY>=Math.ceil(__PP_HERO__.distance)+__PP_HERO__.galleryOverlap-1',timeout=3500)
            assert abs(page.evaluate('scrollY-Math.ceil(__PP_HERO__.distance)-__PP_HERO__.galleryOverlap'))<=1
            print('PASS one swipe completes forward stacking',flush=True)
        page.close()
    # No JavaScript and Reduced Motion both retain normal document flow.
    for reduced in (False,True):
        page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce' if reduced else 'no-preference')
        page.set_content(html,wait_until='domcontentloaded')
        if reduced:
            page.evaluate('''async ([controller,header])=>{const n=document.querySelector('#hero-media-config');const cfg=JSON.parse(n.textContent);cfg.video.desktop=cfg.video.mobile=cfg.video.mobile_lite='data:video/mp4;base64,AAAA';n.textContent=JSON.stringify(cfg);document.body.classList.add('js');document.documentElement.dataset.entranceState='complete';new (await import(controller)).HeroController((await import(header)).initHeader());}''',[module('hero-controller.js'),module('header.js')])
        result=page.evaluate("()=>{let a=document.querySelector('.hero-experience'),b=document.querySelector('.bd');return {gap:b.getBoundingClientRect().top-a.getBoundingClientRect().bottom,motion:a.classList.contains('is-motion'),stage:getComputedStyle(document.querySelector('.hero-stage')).position}}")
        assert not result['motion'] and result['stage']!='sticky' and abs(result['gap'])<=1,result
        assert page.locator('.work').evaluate('e=>getComputedStyle(e).filter')=='none'
        page.close()
        print('PASS native fallback', 'reduced motion' if reduced else 'no JS',flush=True)
    browser.close()
