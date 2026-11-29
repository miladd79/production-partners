"""Real PHP markup, project CSS/fonts and new JS in Chromium; no HTTP required.
Run: python tests/beyond-design-isolated.py (Playwright + PHP + Chromium).
Set CHROMIUM_EXECUTABLE and BD_PREVIEW_DIR optionally.
"""
import base64, os, re, subprocess, mimetypes
from urllib.parse import quote
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
def data(b,mime):
    if isinstance(b,str): b=b.encode()
    return f'data:{mime};base64,'+base64.b64encode(b).decode()
def document():
    html=subprocess.check_output(['php','index.php'],cwd=ROOT).decode()
    css=(ROOT/'assets/css/fonts.css').read_text()
    for f in (ROOT/'assets/fonts').glob('*.woff2'):
        css=css.replace('../fonts/'+f.name,data(f.read_bytes(),'font/woff2'))
    css+='\n'+(ROOT/'assets/css/main.css').read_text()+'\n'+(ROOT/'assets/css/beyond-design.css').read_text()+'\n'+(ROOT/'assets/css/kinetic-text.css').read_text()
    css+='\n'+(ROOT/'assets/css/design-tokens.css').read_text()+'\n'+(ROOT/'assets/css/layout-system.css').read_text()
    css+='\n'+(ROOT/'assets/css/portfolio.css').read_text()
    html=re.sub(r'<link\b[^>]*>','',html)
    html=re.sub(r'<script\b(?![^>]*type="application/json")[^>]*>.*?</script>','',html,flags=re.S)
    html=html.replace('</head>','<style>'+css+'</style></head>')
    for f in (ROOT/'assets/images').rglob('*.svg'):
        html=html.replace(f.relative_to(ROOT).as_posix(),data(f.read_bytes(),'image/svg+xml'))
    for f in (ROOT/'assets/media/slider section').glob('*'):
        if f.is_file() and f.suffix.lower() in ('.jpg','.jpeg','.png','.webp','.avif','.gif','.bmp','.svg'):
            html=html.replace('assets/media/slider%20section/'+quote(f.name,safe=''),data(f.read_bytes(),mimetypes.guess_type(f.name)[0] or 'application/octet-stream'))
    return html
SCRIPT=(ROOT/'assets/js/beyond-design.js').read_text().replace('./kinetic-text.js', data((ROOT/'assets/js/kinetic-text.js').read_bytes(),'text/javascript')).replace('./element-reveal.js', data((ROOT/'assets/js/element-reveal.js').read_bytes(),'text/javascript')).replace('./beyond-slider.js', data((ROOT/'assets/js/beyond-slider.js').read_bytes(),'text/javascript'))
PROBE="""()=>{const q=s=>document.querySelector(s), rect=s=>{let r=q(s).getBoundingClientRect();return [r.x,r.y,r.right,r.bottom,r.width,r.height]};return {section:rect('.bd'),title:rect('.bd-title'),photo:rect('.bd-photo-frame'),glass:rect('.bd-glass-row'),partner:rect('.bd-partner'),lead:rect('.bd-lead'),services:rect('.bd-services'),width:document.documentElement.scrollWidth,viewport:innerWidth,overflows:[...q('.bd').querySelectorAll('.bd-title-line,.bd-partner-copy,.bd-lead,.bd-services')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className)}}"""
def run():
    with sync_playwright() as p:
        opts={'args':['--no-sandbox']}
        if os.getenv('CHROMIUM_EXECUTABLE'):opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
        b=p.chromium.launch(**opts)
        for w,h in [(1920,1080),(1440,900),(1536,705),(1024,768),(768,1024),(390,844),(320,640)]:
            page=b.new_page(viewport={'width':w,'height':h});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.set_content(document());page.evaluate('document.fonts.ready')
            assert page.locator('.bd-title').is_visible()
            before=page.evaluate(PROBE)
            page.add_script_tag(type='module',content=SCRIPT)
            page.wait_for_function("document.querySelector('.bd').hasAttribute('data-bd-ready')")
            page.evaluate("document.querySelector('.bd-glass-row').scrollIntoView({block:'center'})")
            page.wait_for_function("document.querySelector('.bd').hasAttribute('data-bd-running')")
            page.wait_for_timeout(1200)
            info=page.evaluate(PROBE)
            for k in ['title','photo','glass','partner','lead','services']:
                x,y,r,bt,ww,hh=info[k];assert x>=-1 and r<=w+1 and ww>0 and hh>0,(k,info)
            assert not info['overflows'] and info['width']<=w+1,info
            if w>900: assert info['title'][2]<=info['photo'][0],info
            else: assert info['lead'][3]<info['photo'][1],info
            assert info['services'][0]>=info['glass'][0] and info['services'][2]<=info['glass'][2],info
            assert info['glass'][4]<=400.5 and info['photo'][4]-info['glass'][4]>=(28 if w<=900 else 40)-.5,info
            assert abs((info['glass'][0]+info['glass'][2])-(info['photo'][0]+info['photo'][2]))<=1,info
            expected_radius='12px' if w<=900 else '14px'
            assert page.locator('.bd-glass').evaluate('e=>getComputedStyle(e).borderTopLeftRadius')==expected_radius
            assert page.locator('.bd-partner-mark a[href="https://mayhew.ca/"]').count()==1
            assert page.locator('.bd-partner-mark .bd-kicker').bounding_box()['y'] < page.locator('.bd-partner-mark img').bounding_box()['y'] < page.locator('.bd-partner-mark a').bounding_box()['y']
            v=page.locator('.bd-reflection').evaluate('e=>getComputedStyle(e).transform');page.wait_for_timeout(350)
            assert v!=page.locator('.bd-reflection').evaluate('e=>getComputedStyle(e).transform')
            page.evaluate('scrollTo(0,0)');page.wait_for_function("!document.querySelector('.bd').hasAttribute('data-bd-running')")
            assert not errors,errors
            print('PASS',w,h,'editorial layout, logo, glass, reflection',flush=True);page.close()
        page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');page.set_content(document());page.add_script_tag(type='module',content=SCRIPT)
        page.evaluate("document.querySelector('.bd-glass-row').scrollIntoView({block:'center'})");page.wait_for_timeout(200)
        assert page.locator('.bd-reflection').evaluate('e=>getComputedStyle(e).animationName')=='none'
        assert page.locator('.kt-pending,.kt-active').count()==0
        b.close()
    print('PASS: seven viewports, reduced-motion fallback.')
if __name__=='__main__':run()
