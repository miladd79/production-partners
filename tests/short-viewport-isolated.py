"""Real PHP/CSS/JS short viewport regression; fixtures never modify user files."""
import importlib.util, os, re, shutil, tempfile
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
def fixture_document(count):
    with tempfile.TemporaryDirectory() as t:
        dst=Path(t)
        for d in ('components','config','assets/css','assets/images','assets/fonts','assets/js'):
            shutil.copytree(ROOT/d,dst/d)
        shutil.copy(ROOT/'index.php',dst/'index.php')
        folder=dst/'assets/media/slider section';folder.mkdir(parents=True)
        for i in range(count):
            (folder/f'{i:02}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="600"><rect width="480" height="600" fill="#{(0x345947+i*1807)%0xffffff:06x}"/></svg>')
        old=bd.ROOT;bd.ROOT=dst
        try: html=bd.document()
        finally: bd.ROOT=old
        return html.replace('</head>','<style>'+(ROOT/'assets/css/why-partner.css').read_text()+'</style></head>')
BOOT="""async ([controller,header,portfolio,beyond,wp])=>{
 const n=document.querySelector('#hero-media-config'),cfg=JSON.parse(n.textContent);
 cfg.video.desktop=cfg.video.mobile=cfg.video.mobile_lite='data:video/mp4;base64,AAAA';n.textContent=JSON.stringify(cfg);
 document.body.classList.add('js');document.documentElement.dataset.entranceState='complete';
 const h=(await import(header)).initHeader();const hero=new (await import(controller)).HeroController(h);
 (await import(portfolio)).initPortfolio(hero);await import(beyond);await import(wp);
}"""
PROBE="""()=>{const q=s=>document.querySelector(s), r=s=>q(s).getBoundingClientRect();
const story=r('.bd-story'), photo=r('.bd-photo-frame'), glass=r('.bd-glass-row'), nav=r('.bd-slide-navigation'), c=r('.bd-composition'), header=r('.header-shell');
return {section:c.height,top:c.top,header:header.bottom,storyTop:story.top,storyBottom:story.bottom,storyRight:story.right,photoTop:photo.top,photoLeft:photo.left,photoHeight:photo.height,navBottom:nav.bottom,dots:r('.bd-slide-dots').height,overflow:document.documentElement.scrollWidth-innerWidth,
 serviceFit:r('.bd-services').left>=glass.left-1&&r('.bd-services').right<=glass.right+1,
 bad:[...document.querySelectorAll('.wp-metric,.wp-tab,.bd-title-line,.bd-partner-copy,.bd-lead,.next-section,.site-footer')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className),
 widths:[r('.work-heading').width,r('.bd-shell').width,r('.wp-shell').width]}}
"""
def run():
    html=fixture_document(8); many=fixture_document(24)
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE','/usr/bin/chromium'),args=['--no-sandbox'])
        for w,h in [(1920,1080),(1920,842),(1536,705),(1440,760),(1366,625),(1280,550),(1024,600),(901,550),(900,600),(768,1024),(390,844),(320,640)]:
            page=b.new_page(viewport={'width':w,'height':h},has_touch=w<=1024,is_mobile=w<=1024,device_scale_factor=1)
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.set_content(html,wait_until='domcontentloaded');page.evaluate('document.fonts.ready')
            page.evaluate(BOOT,[module(x) for x in ['hero-controller.js','header.js','portfolio.js','beyond-design.js','why-partner.js']]);page.wait_for_function('window.__PP_HERO__?.motion');page.wait_for_timeout(180)
            hero=page.evaluate('''()=>{const r=s=>document.querySelector(s).getBoundingClientRect();return {header:r('.header-shell').bottom,content:r('.hero-content').top,actions:r('.hero-actions').bottom}}''')
            assert hero['content']>=hero['header']-2 and hero['actions']<=h+1, (w,h,hero)
            page.evaluate('scrollTo(0,Math.floor(__PP_HERO__.distance*.4))');page.wait_for_timeout(180)
            split=page.evaluate('''()=>{const a=[...document.querySelectorAll('.project-card')].slice(0,4).map(x=>x.getBoundingClientRect());return {top:Math.min(...a.map(r=>r.top)),bottom:Math.max(...a.map(r=>r.bottom)),left:Math.min(...a.map(r=>r.left)),right:Math.max(...a.map(r=>r.right))}}''')
            assert split['top']>=hero['header']-2 and split['bottom']<=h+1 and split['left']>=-1 and split['right']<=w+1,(w,h,split)
            page.evaluate('__PP_HERO__.goToWork(false)');page.wait_for_timeout(180)
            gallery=page.evaluate('''()=>{const r=s=>document.querySelector(s).getBoundingClientRect(),a=[...document.querySelectorAll('.project-card')].map(x=>x.getBoundingClientRect());return {head:r('.work-heading').top,header:r('.header-shell').bottom,headingBottom:r('.work-heading').bottom,first:Math.min(...a.map(x=>x.top)),last:Math.max(...a.map(x=>x.bottom))}}''')
            assert gallery['head']>=gallery['header']+10 and gallery['first']>=gallery['headingBottom']+9 and gallery['last']<=h-10,(w,h,gallery)
            page.evaluate('scrollTo(0,Math.ceil(__PP_HERO__.distance)+__PP_HERO__.galleryOverlap)');page.wait_for_timeout(250)
            page.evaluate("document.documentElement.dataset.motion='off';document.dispatchEvent(new Event('pp-motion-change'))")
            for theme in ['light','dark']:
                page.evaluate('(v)=>document.documentElement.dataset.theme=v',theme)
                info=page.evaluate(PROBE)
                assert info['overflow']<=1 and not info['bad'] and info['serviceFit'] and info['dots']<=44.5,(w,h,theme,info)
                assert max(info['widths'])-min(info['widths'])<=1.5,(w,h,info)
                if w>900:
                    assert abs(info['top'])<=2 and abs(info['section']-h)<=2,(w,h,info)
                    assert min(info['photoTop'],info['storyTop'])>=info['header']+12,(w,h,info)
                    assert max(info['navBottom'],info['storyBottom'])<=h-12,(w,h,info)
                    assert info['storyRight']<=info['photoLeft'],(w,h,info)
                else: assert info['storyBottom']<=info['photoTop']-10,(w,h,info)
            assert not errors,errors
            print('PASS',w,h,'hero, gallery, BD, Mayhew, KPI, capabilities, CTA/footer, both themes','nav bottom',round(info['navBottom']),flush=True);page.close()
        page=b.new_page(viewport={'width':1280,'height':550},reduced_motion='reduce')
        page.set_content(many,wait_until='domcontentloaded');page.add_script_tag(type='module',content=bd.SCRIPT)
        page.evaluate("document.querySelector('.bd-composition').scrollIntoView({block:'start'})")
        page.wait_for_function("document.querySelector('.bd-media').dataset.slideCurrent==='0'")
        page.evaluate("document.querySelector('.bd [data-slide-index=\"23\"]').click()")
        page.wait_for_function("document.querySelector('.bd-media').dataset.slideCurrent==='23'")
        assert page.evaluate('''()=>{const s=document.querySelector('.bd-slide-dots'),d=s.lastElementChild.getBoundingClientRect(),r=s.getBoundingClientRect();return s.scrollLeft>0&&d.right<=r.right+1&&d.left>=r.left-1&&s.clientHeight<=44.5}''')
        y=page.evaluate('scrollY');page.evaluate("document.querySelector('.bd [data-slide-index=\"0\"]').click()")
        page.wait_for_function("document.querySelector('.bd-media').dataset.slideCurrent==='0'")
        assert abs(page.evaluate('scrollY')-y)<=1 and page.locator('.bd-slide-dots').first.evaluate('e=>e.scrollLeft')<=1
        print('PASS 24 images, selected dot visible, no vertical scroll',flush=True);b.close()
if __name__=='__main__':run()
