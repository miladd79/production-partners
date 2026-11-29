"""Real browser input regression for the production bidirectional stage driver.
Uses actual controller module and a lightweight sticky DOM fixture, no media/HTTP.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64
import os

ROOT = Path(__file__).resolve().parents[1]
def data(s): return 'data:text/javascript;base64,' + base64.b64encode(s.encode()).decode()
config = data((ROOT/'assets/js/hero-motion-config.js').read_text())
module = data((ROOT/'assets/js/hero-stage-scroll.js').read_text().replace('./hero-motion-config.js',config))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE','/usr/bin/chromium'),args=['--no-sandbox'])
    for w,h,touch in [(1440,900,False),(390,844,True),(1194,834,True),(1366,1024,True)]:
        page = browser.new_page(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch,device_scale_factor=1)
        page.set_content('''<meta name="viewport" content="width=device-width,initial-scale=1"><style>
html,body{margin:0;scroll-behavior:auto}#track{height:calc(100vh + 1600px)}#stage{position:sticky;top:0;height:100vh;background:#333}#next{position:relative;margin-top:-600px;height:2500px;background:#ccc}</style><div id="track"><div id="stage"></div></div><div id="next"></div>''')
        page.evaluate('''async url=>{const m=await import(url);window.hero={panelAxis:matchMedia('(max-width:1024px), (pointer:coarse) and (max-width:1366px)').matches?'rows':'columns',motion:true,distance:1000,galleryOverlap:600,reduce:matchMedia('(prefers-reduced-motion: reduce)'),track:document.querySelector('#track'),stage:document.querySelector('#stage'),request(){},render(){this.progress=Math.min(1,scrollY/1000)}};window.driver=new m.HeroStageScroll(hero,{...m.STAGE_SCROLL,revealSplitMs:380,rowsGalleryMs:480,galleryExitMs:380});}''',module)
        cdp=page.context.new_cdp_session(page)
        def check(y):
            page.wait_for_function('(y)=>Math.abs(scrollY-y)<=1 && driver.target===null',arg=y,timeout=4000)
        def wait(): page.wait_for_timeout(300)
        def swipe(down,dist=85):
            x,y=w//2,int(h*.55)
            def send(t,pts): cdp.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':pts})
            send('touchStart',[{'x':x,'y':y}])
            for i in range(1,7):
                send('touchMove',[{'x':x,'y':y+(-1 if down else 1)*dist*i/6}])
            send('touchEnd',[])
        def gesture(down,burst=False):
            if touch: swipe(down,180 if burst else 65)
            else:
                page.mouse.move(w//2,h//2)
                for _ in range(12 if burst else 1):
                    page.mouse.wheel(0,(5000 if burst else 80)*(1 if down else -1))
                    if burst:page.wait_for_timeout(40)
        for down,y in [(True,400),(True,1000),(True,1600),(False,1000),(False,400),(False,0)]:
            gesture(down,True);check(y);wait();assert abs(page.evaluate('scrollY')-y)<=1
        # Early independent reverse input must be queued, including target 0.
        page.evaluate('scrollTo(0,1000)');wait();gesture(False)
        page.wait_for_function('driver.target===1 && driver.transitionFraction>=.85')
        gesture(False);check(0);wait()
        # A fresh forward input still works after early reverse.
        gesture(True);check(400);wait();gesture(True);check(1000);wait()
        # Native return from below stops at the overlap boundary, not an earlier stage.
        page.evaluate('scrollTo(0,1700)');wait()
        gesture(False,True);check(1600);wait();gesture(False);check(1000);wait()
        # Reduced Motion must remain normal native document scrolling.
        page.emulate_media(reduced_motion='reduce');assert not page.evaluate('driver.active()')
        print('PASS',w,h,'touch' if touch else 'wheel','six stops, momentum, early reverse and native return',flush=True)
        page.close()
    browser.close()
