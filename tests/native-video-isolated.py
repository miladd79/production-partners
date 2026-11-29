"""Isolated DOM test using PHP-generated markup, real modules, actual V6.1 excerpt.
Requires php, ffmpeg, Playwright, Pillow, and Chrome/Chromium. Does not test HTTP.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
import re,base64,subprocess,json,io,os,tempfile,atexit
from PIL import Image,ImageChops,ImageStat
root=Path(__file__).resolve().parents[1]
# Stream-copy a short test-only excerpt; production media is never modified.
tmp=tempfile.TemporaryDirectory(); atexit.register(tmp.cleanup)
fixture=Path(tmp.name)/'native-v61-test.mp4'
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-ss','8','-i',str(root/'assets/media/hero/hero-desktop-v6.1-web.mp4'),'-t','7','-c','copy','-movflags','+faststart','-y',str(fixture)],check=True)
def data(s,m='text/javascript'): return f'data:{m};base64,'+base64.b64encode(s if isinstance(s,bytes) else s.encode()).decode()
mods={}
def module(name):
 if name not in mods:
  s=(root/'assets/js'/name).read_text()
  s=re.sub(r"(['\"])\./([^'\"]+\.js)\1",lambda m:m[1]+module(m[2])+m[1],s)
  mods[name]=data(s)
 return mods[name]
html=subprocess.check_output(['php','index.php'],cwd=root).decode()
# Actual PHP-generated markup and stylesheet; no network resources in isolated test.
html=re.sub(r'<script\b(?![^>]*type="application/json")[^>]*>.*?</script>','',html,flags=re.S)
html=re.sub(r'<link\b[^>]*>','',html)
html=html.replace('</head>','<style>'+ '\n'.join((root/'assets/css'/f).read_text() for f in ['main.css','design-tokens.css','layout-system.css'])+'</style></head>')
poster=data((root/'assets/media/hero/hero-desktop-v6.1-poster.webp').read_bytes(),'image/webp')
# Use one data poster for desktop test, preserve real card images as data URIs.
html=html.replace('assets/media/hero/hero-desktop-v6.1-poster.webp',poster).replace('assets/media/hero/hero-mobile-v6.1-poster.webp',poster)
for f in (root/'assets/images').glob('*.svg'):
 html=html.replace('assets/images/'+f.name,data(f.read_bytes(),'image/svg+xml'))
with sync_playwright() as p:
 b=p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_EXECUTABLE']} if os.environ.get('CHROMIUM_EXECUTABLE') else {'channel':'chrome'}),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 page=b.new_page(viewport={'width':1440,'height':900})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(html,wait_until='domcontentloaded')
 page.evaluate('''async ([controller,header,video])=>{const n=document.querySelector('#hero-media-config');const cfg=JSON.parse(n.textContent);cfg.video.desktop=video;n.textContent=JSON.stringify(cfg);document.body.classList.add('js');document.documentElement.dataset.entranceState='complete';const h=(await import(header)).initHeader();new (await import(controller)).HeroController(h);}''',[module('hero-controller.js'),module('header.js'),data(fixture.read_bytes(),'video/mp4')])
 page.wait_for_function("window.__PP_HERO__?.video?.surfaceReady && !document.querySelector('video').paused && getComputedStyle(document.querySelector('video')).opacity==='1'",timeout=12000)
 assert page.evaluate("getComputedStyle(document.querySelector('#hero-photo')).filter==='none' && getComputedStyle(document.querySelector('video')).filter==='none' && getComputedStyle(document.querySelector('video')).opacity==='1'")
 assert not page.evaluate("window.__PP_HERO__.livePanels.running")
 print('native playback; no tiles; no panel rendering before split',flush=True)
 distance=page.evaluate('window.__PP_HERO__.distance')
 page.mouse.move(700,400);page.mouse.wheel(0,5000)
 page.wait_for_function("Math.abs(window.__PP_HERO__.progress-.4)<.003 && !window.__PP_HERO__.stageScroll.getDiagnostics().running",timeout=6000)
 page.wait_for_function("window.__PP_HERO__.livePanels.canvases.every(c=>!c.hidden)",timeout=5000)
 print('stage2 heights',page.evaluate("[...document.querySelectorAll('.project-card')].slice(0,4).map(c=>c.getBoundingClientRect().height)"),flush=True)
 def sample(): return page.evaluate("window.__PP_HERO__.livePanels.getDiagnostics()")
 first=sample();page.wait_for_timeout(700);second=sample();print('draw and resize counters',first['drawCount'],second['drawCount'],first['resizeCount'],second['resizeCount'],flush=True)
 assert second['drawCount']>first['drawCount'] and second['resizeCount']==first['resizeCount']
 regs=page.evaluate("[...document.querySelectorAll('.card-front')].map(c=>{const r=c.getBoundingClientRect(); return {x:Math.round(r.x+r.width*.2),y:Math.round(r.y+r.height*.2),width:Math.floor(r.width*.6),height:Math.floor(r.height*.6)}})")
 im1=[page.screenshot(clip=r) for r in regs];page.wait_for_timeout(700);im2=[page.screenshot(clip=r) for r in regs]
 diffs=[sum(ImageStat.Stat(ImageChops.difference(Image.open(io.BytesIO(a)).convert('RGB'),Image.open(io.BytesIO(c)).convert('RGB'))).mean)/3 for a,c in zip(im1,im2)]
 print('visible differences',diffs,flush=True);assert min(diffs)>.5
 page.screenshot(path=str(root/'tests'/'native-video-stage2-test.png'))
 page.evaluate('(d)=>scrollTo(0, d*.53)',distance);page.wait_for_timeout(300);assert sample()['resizeCount']==second['resizeCount']
 page.evaluate('(d)=>scrollTo(0, d*.9)',distance);page.wait_for_timeout(300);assert page.evaluate("document.querySelector('video').paused && !window.__PP_HERO__.livePanels.running")
 page.evaluate('(d)=>scrollTo(0, d*.4)',distance);page.wait_for_timeout(500);assert page.evaluate("!document.querySelector('video').paused && window.__PP_HERO__.livePanels.running")
 assert not errors,errors
 print('PASS actual PHP-generated markup + real JS modules + V6.1 excerpt (isolated DOM, no HTTP)',flush=True)
 b.close()
