"""Actual PHP markup and hero modules in Chromium; poster/fallback path.
Run with PHP, Playwright and Chromium. No production video needed.
"""
import importlib.util, os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('horizontal',ROOT/'tests/horizontal-hero-isolated.py')
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
html=mod.bd.document()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE','/usr/bin/chromium'),args=['--no-sandbox'])
    for w,h,touch in [(320,640,True),(390,844,True),(768,1024,True),(1024,600,False),(1194,834,True),(1366,1024,True),(1440,900,False)]:
        page=b.new_page(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch,device_scale_factor=1)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(html,wait_until='domcontentloaded')
        page.evaluate(mod.BOOT,[mod.module('hero-controller.js'),mod.module('header.js'),'data:video/mp4;base64,AAAA'])
        page.wait_for_function('__PP_HERO__?.motion');page.wait_for_timeout(150)
        rows=w<=1024 or (touch and w<=1366)
        assert page.evaluate('__PP_HERO__.panelAxis')==('rows' if rows else 'columns')
        # Use production durations and the native input path.
        def at(progress):
            page.wait_for_function('(p)=>Math.abs(__PP_HERO__.progress-p)<.004 && !__PP_HERO__.stageScroll.getDiagnostics().running',arg=progress,timeout=6000)
        def gesture():
            if touch:
                c=page.context.new_cdp_session(page)
                x=w/2;y=h*.76
                def send(t,points):c.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':points})
                send('touchStart',[{'x':x,'y':y}])
                for i in range(1,9):
                    send('touchMove',[{'x':x,'y':y-i*8}]);page.wait_for_timeout(15)
                send('touchEnd',[]);c.detach()
            else:
                page.mouse.move(w/2,h*.65);page.mouse.wheel(0,100)
        def color(theme):
            return page.evaluate('''theme=>{document.documentElement.dataset.theme=theme;return getComputedStyle(document.querySelector('.hero-stage')).backgroundColor}''',theme)
        def themes():
            assert color('light')=='rgb(243, 241, 235)'
            assert color('dark')=='rgb(23, 29, 26)'
        gesture();at(.4);themes();page.wait_for_timeout(300)
        gesture()
        if rows:
            at(1);themes();page.wait_for_timeout(350);assert page.evaluate('Math.abs(scrollY-Math.ceil(__PP_HERO__.distance))<=1')
            assert page.evaluate("document.querySelectorAll('.project-card.is-ready').length===5")
        else:
            page.wait_for_timeout(400);assert .4<page.evaluate('__PP_HERO__.progress')<.736
            themes()
            page.evaluate('__PP_HERO__.goToWork(false)');at(1);themes()
        assert not errors,errors
        print('PASS',w,h,'rows auto gallery' if rows else 'desktop manual','both themes',flush=True);page.close()
    b.close()
