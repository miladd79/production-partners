"""Real PHP/CSS/JS responsive hero test. Requires PHP, Playwright, Chromium,
ffmpeg and an input video passed via HERO_TEST_VIDEO (test-only excerpt).
Uses isolated DOM, not an HTTP server; does not modify production media.
"""
import os, re, tempfile, subprocess, importlib.util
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
BOOT="""async ([controller,header,video])=>{
 const n=document.querySelector('#hero-media-config'),cfg=JSON.parse(n.textContent);
 cfg.video.desktop=cfg.video.mobile=cfg.video.mobile_lite=video;n.textContent=JSON.stringify(cfg);
 document.body.classList.add('js');document.documentElement.dataset.entranceState='complete';
 new (await import(controller)).HeroController((await import(header)).initHeader());
}"""
RECTS="""()=>{const a=[...document.querySelectorAll('.project-card')].slice(0,4).map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});return {a,header:document.querySelector('.header-shell').getBoundingClientRect().bottom,overflow:document.documentElement.scrollWidth-innerWidth}}"""

def run():
    with tempfile.TemporaryDirectory() as t:
        clip=Path(t)/'clip.mp4';poster=Path(t)/'poster.png'
        source=os.environ.get('HERO_TEST_VIDEO',str(ROOT/'assets/media/hero/hero-mobile-v6.1-lite.mp4'))
        subprocess.run(['ffmpeg','-v','error','-y','-ss','2','-i',source,'-t','4','-vf','scale=360:-2','-an','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',str(clip)],check=True)
        subprocess.run(['ffmpeg','-v','error','-y','-i',str(clip),'-frames:v','1',str(poster)],check=True)
        html=bd.document()
        for name in ['hero-desktop-v6.1-poster.webp','hero-mobile-v6.1-poster.webp']:
            html=html.replace('assets/media/hero/'+name,bd.data(poster.read_bytes(),'image/png'))
        video=bd.data(clip.read_bytes(),'video/mp4')
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE','/usr/bin/chromium'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
            for w,h,touch in [(320,640,True),(390,844,True),(768,1024,True),(1024,600,True),(1194,834,True),(1366,1024,True),(1280,720,False),(1920,900,False)]:
                page=b.new_page(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch,device_scale_factor=1)
                errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
                page.set_content(html,wait_until='domcontentloaded');page.evaluate(BOOT,[module('hero-controller.js'),module('header.js'),video]);page.wait_for_function('__PP_HERO__?.video?.surfaceReady',timeout=12000)
                rows=w<=1024 or (touch and w<=1366)
                axis='rows' if rows else 'columns'
                assert page.evaluate('__PP_HERO__.panelAxis')==axis
                start=page.evaluate('__PP_HERO__.start');assert all(abs(r[1]-i*h/4)<1 and abs(r[2]-w)<1 for i,r in enumerate(start)) if rows else all(abs(r[0]-i*w/4)<1 and abs(r[3]-h)<1 for i,r in enumerate(start))
                def go(progress):
                    page.evaluate('(p)=>scrollTo({top:Math.round(__PP_HERO__.distance*p),behavior:"instant"})',progress)
                    page.wait_for_function('(p)=>Math.abs(__PP_HERO__.progress-p)<.004',arg=progress)
                go(.4);page.wait_for_function('__PP_HERO__.livePanels.canvases.every(c=>!c.hidden)');info=page.evaluate(RECTS);a=info['a']
                assert info['overflow']<=1 and min(r[1] for r in a)>=info['header']-2 and max(r[1]+r[3] for r in a)<=h+1,(w,h,info)
                if rows:
                    assert all(r[2]>r[3] for r in a) and all(a[i+1][1]>a[i][1]+a[i][3] for i in range(3)),a
                else: assert all(a[i+1][0]>a[i][0]+a[i][2] for i in range(3)),a
                before=page.evaluate('__PP_HERO__.livePanels.getDiagnostics()');page.wait_for_timeout(350);after=page.evaluate('__PP_HERO__.livePanels.getDiagnostics()');assert after['drawCount']>before['drawCount'] and before['resizeCount']==after['resizeCount']
                assert after['axis']==axis
                go(.74);assert page.evaluate('''axis=>[...document.querySelectorAll('.card-rotor')].slice(0,4).every(e=>e.style.transform.includes('rotate'+axis+'(180deg)'))''','X' if rows else 'Y')
                # Back faces compensate the same rotation, so gallery images are upright.
                assert page.evaluate('''()=>[...document.querySelectorAll('.card-back')].slice(0,4).every(e=>getComputedStyle(e).transform.startsWith('matrix3d'))''')
                go(1);assert page.evaluate("document.querySelectorAll('.project-card.is-ready').length===5")
                go(.4);page.wait_for_function('__PP_HERO__.livePanels.running');go(0);assert not page.evaluate('__PP_HERO__.livePanels.running')
                if w==390:
                    go(.4);page.set_viewport_size({'width':1440,'height':900});page.wait_for_function("__PP_HERO__.panelAxis==='columns' && __PP_HERO__.livePanels.axis==='columns'");page.wait_for_function('__PP_HERO__.livePanels.canvases.every(c=>!c.hidden)');assert abs(page.evaluate('__PP_HERO__.progress')-.4)<.004
                assert not errors,errors
                print('PASS',w,h,axis,'handoff, live frames, flip, gallery, reverse',flush=True);page.close()
            b.close()
if __name__=='__main__':run()
