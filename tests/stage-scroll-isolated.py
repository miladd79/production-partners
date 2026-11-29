"""Isolated real-browser input fixture; does not load the PHP UI, video, or WebGL."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import base64
import os
root=Path(__file__).resolve().parents[1]
def url(s): return 'data:text/javascript;base64,'+base64.b64encode(s.encode()).decode()
config=url((root/'assets/js/hero-motion-config.js').read_text())
mod=url((root/'assets/js/hero-stage-scroll.js').read_text().replace('./hero-motion-config.js',config))
with sync_playwright() as p:
 opts={'args':['--no-sandbox']}
 exe=os.environ.get('CHROMIUM_EXECUTABLE')
 if exe: opts['executable_path']=exe
 else: opts['channel']='chrome'
 b=p.chromium.launch(**opts)
 def setup(mobile=False):
  page=b.new_page(viewport={'width':390 if mobile else 1280,'height':844 if mobile else 800},has_touch=mobile,is_mobile=mobile)
  page.set_content('<meta name=viewport content="width=device-width, initial-scale=1"><style>html,body{margin:0;scroll-behavior:auto}#track{height:'+str(1844 if mobile else 1800)+'px}#stage{height:'+str(844 if mobile else 800)+'px;position:sticky;top:0;background:#333}#next{height:2200px}</style><div id=track><div id=stage></div></div><div id=next></div>')
  page.evaluate('''async url=>{const m=await import(url);window.hero={panelAxis:innerWidth<=1024?"rows":"columns",motion:true,distance:1000,reduce:matchMedia('(prefers-reduced-motion: reduce)'),track:document.querySelector('#track'),stage:document.querySelector('#stage'),request(){}};window.driver=new m.HeroStageScroll(hero,{...m.STAGE_SCROLL,revealSplitMs:180,reverseExtraMs:80,galleryMs:150,rowsGalleryMs:380});}''',mod)
  return page
 page=setup();page.mouse.move(400,300)
 def y(): return page.evaluate('scrollY')
 def wait(ms=320): page.wait_for_timeout(ms)
 def wheel(d): page.mouse.wheel(0,d);wait(35)
 def check(n): page.wait_for_function('(n)=>Math.abs(scrollY-n)<=1 && !driver.getDiagnostics().running',arg=n,timeout=3000)
 wheel(5000)
 for _ in range(16): wheel(5000)
 check(400);print('wheel burst: direct split, no skip')
 wait();wheel(90);a=y();assert 400<a<736,a
 wait(550);assert y()==a and not page.evaluate('driver.getDiagnostics().running');print('manual rotation stops with input',a)
 wheel(-45);check(0);print('one reverse input from partial rotation returns to hero')
 wait();wheel(120);check(400);wait();wheel(5000);assert y()<736;print('one huge delta bounded',y())
 for _ in range(20):wheel(5000)
 check(736);wait(150);assert y()==736;print('burst clamped at last rotation; no morph')
 wait();wheel(5000);check(1000);print('fresh scroll triggers auto gallery')
 wait();wheel(500);assert y()>1000;print('native exit')
 wait();wheel(-5000);check(1000)
 wait();wheel(-5000);check(736);print('automatic reverse gallery')
 wait();wheel(-90);check(0);print('one reverse input from fully rotated cards returns to hero')
 wait();wheel(120);check(400);wait();wheel(-90);check(0);print('one reverse input from unrotated cards returns to hero')
 wait();wheel(5000);page.keyboard.press('End');wait(400);assert y()>1000 and not page.evaluate('driver.getDiagnostics().running');print('keyboard escape')
 page.evaluate('scrollTo(0,0)');wait();page.emulate_media(reduced_motion='reduce');wheel(600);wait();assert y()>400;print('reduced motion native')
 page.close()
 page=setup();page.mouse.move(400,300)
 wheel(120);check(400);wait()
 for _ in range(4):wheel(100)
 assert 400<y()<736,y()
 wheel(100);check(736)
 wheel(100);wait(120);assert y()==736,'momentum entered gallery'
 wait();wheel(100);check(1000)
 print('normal wheel: five 100px inputs complete rotation; fresh gesture opens gallery')
 page.close()
 page=setup(True);c=page.context.new_cdp_session(page)
 def touch(typ,pts):c.send('Input.dispatchTouchEvent',{'type':typ,'touchPoints':[{'x':x,'y':yy,'id':i} for i,(x,yy) in enumerate(pts)]})
 def swipe(a,z):
  touch('touchStart',[(180,a)])
  for i in range(1,13):touch('touchMove',[(180,a+(z-a)*i/12)]);wait(20)
  touch('touchEnd',[])
 swipe(740,100);check(400);print('mobile: first swipe direct split')
 swipe(650,590);check(1000);print('mobile: short fresh swipe completes rotations and gallery')
 swipe(100,740);check(736);swipe(100,740);check(0);print('mobile reverse gallery then one swipe to hero')
 swipe(740,100);check(400);swipe(750,80);check(1000);print('mobile long swipe stops at gallery, no native exit')
 # Native page scrolling and multi-touch must not be captured.
 touch('touchStart',[(110,350),(250,350)]);touch('touchMove',[(70,350),(290,350)]);touch('touchEnd',[]);assert not page.evaluate('driver.getDiagnostics().running');print('pinch not captured')
 b.close()
