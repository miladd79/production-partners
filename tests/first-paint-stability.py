"""Isolated first-paint/layout regression with real PHP output, CSS and JS.
No HTTP; intentionally delay controller and full poster, and use local font data.
Run with Python + Playwright, PHP, Chromium; CHROMIUM_EXECUTABLE optional.
"""
import base64, os, re, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
def data(b, mime):
    if isinstance(b, str): b=b.encode()
    return f'data:{mime};base64,' + base64.b64encode(b).decode()
def document(fonts=True):
    html=subprocess.check_output(['php','index.php'],cwd=ROOT).decode()
    css='\n'.join((ROOT/'assets/css'/f).read_text() for f in ['main.css','design-tokens.css','layout-system.css'])
    fc=(ROOT/'assets/css/fonts.css').read_text()
    if fonts:
        for f in (ROOT/'assets/fonts').glob('*.woff2'):
            fc=fc.replace('../fonts/'+f.name,data(f.read_bytes(),'font/woff2'))
    else: fc='' # unavailable fonts: stable fallback
    html=re.sub(r'<link\b[^>]*>', '', html)
    def keep_boot(match):
        script = match[0]
        if script.startswith('<script id="boot-scroll">'):
            return script
        if 'src="assets/js/boot-scroll.js"' in script:
            return '<script>' + (ROOT/'assets/js/boot-scroll.js').read_text() + '</script>'
        return ''
    html=re.sub(r'<script\b(?![^>]*type="application/json")[^>]*>.*?</script>',keep_boot,html,flags=re.S)
    html=html.replace('</head>','<style>'+fc+'\n'+css+'</style></head>')
    # The full poster is deliberately unavailable: the embedded preview must work.
    html=re.sub(r'assets/media/hero/[^"<> ]+\.webp','about:blank#delayed-poster',html)
    for f in (ROOT/'assets/images').glob('*.svg'):
        html=html.replace('assets/images/'+f.name,data(f.read_bytes(),'image/svg+xml'))
    return html
mods={}
def module(name):
    if name not in mods:
        source=(ROOT/'assets/js'/name).read_text()
        source=re.sub(r"(['\"])\./([^'\"]+\.js)\1",lambda m:m[1]+module(m[2])+m[1],source)
        mods[name]=data(source,'text/javascript')
    return mods[name]
probe="""() => {const q=s=>document.querySelector(s), rect=s=>{let r=q(s).getBoundingClientRect();return [r.x,r.y,r.width,r.height]}, h=q('#hero-title');return {header:rect('.header-shell'),brand:rect('.brand'),cta:rect('.header-cta'),content:rect('#hero-content'),headline:rect('#hero-title'),font:getComputedStyle(h).fontSize,trackY:rect('#hero-experience')[1],preview:q('.hero-preview img')?.naturalWidth||0,state:document.documentElement.dataset.entranceState,mode:document.documentElement.dataset.motionMode||null}}"""
def run():
    with sync_playwright() as p:
        opts={'args':['--no-sandbox']}
        if os.environ.get('CHROMIUM_EXECUTABLE'): opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
        b=p.chromium.launch(**opts)
        for w,h,fonts in [(1440,900,True),(1536,705,True),(1280,550,True),(390,844,True),(390,650,False)]:
            page=b.new_page(viewport={'width':w,'height':h}); errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.set_content(document(fonts),wait_until='domcontentloaded')
            page.wait_for_function("document.querySelector('.hero-preview img')?.naturalWidth>0")
            page.evaluate('document.fonts.ready')
            before=page.evaluate(probe)
            page.wait_for_timeout(450)
            page.evaluate('''async ([header,controller])=>{const n=document.querySelector('#hero-media-config');const cfg=JSON.parse(n.textContent);cfg.video.desktop=cfg.video.mobile=cfg.video.mobile_lite='data:video/mp4;base64,AAAA';n.textContent=JSON.stringify(cfg);document.body.classList.add('js');const h=(await import(header)).initHeader();new (await import(controller)).HeroController(h);}''',[module('header.js'),module('hero-controller.js')])
            page.wait_for_timeout(450);after=page.evaluate(probe)
            print(w,h, 'header',before['header'],after['header'],'brand',before['brand'],after['brand'],'headline',before['font'],after['font'],'content',before['content'],after['content'],flush=True)
            for k in ['header','brand','cta','content','headline']:
                assert max(abs(a-b) for a,b in zip(before[k],after[k]))<=1.1,(k,before,after)
            assert before['font']==after['font'] and abs(after['trackY'])<=1
            assert before['preview']>0 and after['preview']>0
            assert not errors,errors
            page.wait_for_function("document.documentElement.dataset.entranceState==='complete'",timeout=4000)
            assert page.evaluate("getComputedStyle(document.querySelector('video')).opacity==='0'")
            page.close()
        b.close()
if __name__=='__main__':run()
