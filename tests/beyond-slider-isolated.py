"""Real PHP discovery and slider JS in Chromium; temporary fixtures, no user files changed."""
import importlib.util, os, shutil, subprocess, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('bd',ROOT/'tests/beyond-design-isolated.py')
bd=importlib.util.module_from_spec(spec);spec.loader.exec_module(bd)
script=bd.SCRIPT.replace('initBeyondSlider(slider);','initBeyondSlider(slider, {hold:700,fade:220,visibleRatio:.35});')
def current(page):return page.locator('.bd [data-bd-slider]').get_attribute('data-slide-current')
def wait_current(page,i):page.wait_for_function("i=>document.querySelector('.bd [data-bd-slider]').dataset.slideCurrent===String(i)",arg=i,timeout=5000)
def view(page):
    page.locator('.bd .bd-photo-frame').evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
    page.mouse.move(1,1)
def reset(page):page.evaluate('scrollTo(0,0)');page.wait_for_timeout(200)
def svg(color):return f'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="600"><rect width="480" height="600" fill="{color}"/></svg>'
with tempfile.TemporaryDirectory() as t:
    tmp=Path(t);bd.ROOT=tmp
    for d in ('components','config','assets/css','assets/js','assets/images','assets/fonts'):
        shutil.copytree(ROOT/d,tmp/d)
    shutil.copy(ROOT/'index.php',tmp/'index.php')
    folder=tmp/'assets/media/slider section';folder.mkdir(parents=True)
    (folder/'10 last.svg').write_text(svg('#2040b0'));(folder/'2 second.svg').write_text(svg('#207e42'));(folder/'1 first #.svg').write_text(svg('#b04020'));(folder/'3 broken.png').write_text('not an image')
    (folder/'not-image.txt').write_text('ignored');(folder/'subfolder.svg').mkdir()
    raw=subprocess.check_output(['php','index.php'],cwd=tmp).decode()
    assert raw.index('1%20first%20%23.svg')<raw.index('2%20second.svg')<raw.index('3%20broken.png')<raw.index('10%20last.svg')
    assert 'not-image.txt' not in raw and 'subfolder.svg' not in raw
    html=bd.document();opts={'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_EXECUTABLE'):opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
    with sync_playwright() as p:
        b=p.chromium.launch(**opts)
        for w,h in [(1440,900),(390,844),(320,640)]:
            page=b.new_page(viewport={'width':w,'height':h});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.set_content(html);page.evaluate('document.fonts.ready');section_height=page.locator('.bd').bounding_box()['height'];page.add_script_tag(type='module',content=script)
            reset(page);assert current(page) is None
            view(page);wait_current(page,0)
            assert abs(page.locator('.bd').bounding_box()['height']-section_height)<1
            frame=page.locator('.bd .bd-photo-frame');before=frame.bounding_box()
            page.wait_for_function("document.querySelector('.bd [data-bd-slider]').dataset.slideState==='transition'",timeout=5000)
            assert page.locator('.bd .bd-slide.is-outgoing').count()==1 and page.locator('.bd .bd-slide.is-incoming').count()==1
            wait_current(page,1);wait_current(page,3);wait_current(page,0)
            assert page.locator('.bd [data-slide-index="2"]').is_disabled()
            frame.hover();page.wait_for_timeout(300);i=current(page);page.wait_for_timeout(1050);assert current(page)==i
            page.mouse.move(1,1);page.wait_for_function("i=>document.querySelector('.bd [data-bd-slider]').dataset.slideCurrent!==i",arg=i,timeout=4000)
            page.wait_for_function("document.querySelector('.bd [data-bd-slider]').dataset.slideState==='hold'")
            target=0 if current(page)!='0' else 1
            page.locator(f'.bd [data-slide-index="{target}"]').click();wait_current(page,target)
            page.wait_for_timeout(1050);assert current(page)==str(target)
            page.evaluate('document.activeElement.blur()');page.mouse.move(1,1)
            page.evaluate("document.documentElement.dataset.motion='off';document.dispatchEvent(new Event('pp-motion-change'))")
            page.wait_for_timeout(300);i=current(page);page.wait_for_timeout(1050);assert current(page)==i
            assert page.locator('.bd .bd-slide.is-current').count()==1 and page.locator('.bd .bd-slide.is-current').evaluate('e=>e.naturalWidth')>0
            page.evaluate("document.documentElement.dataset.motion='on';document.dispatchEvent(new Event('pp-motion-change'))")
            view(page);reset(page);i=current(page);page.wait_for_timeout(1100);assert current(page)==i
            view(page);page.wait_for_function("i=>document.querySelector('.bd [data-bd-slider]').dataset.slideCurrent!==i",arg=i,timeout=5000)
            assert abs(frame.bounding_box()['height']-before['height'])<1 and abs(frame.bounding_box()['width']-before['width'])<1
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth') and not errors,errors
            page.close();print('PASS slider loop, broken file, hover, focus, motion, offscreen, geometry',w,h,flush=True)
        page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');page.set_content(html);page.add_script_tag(type='module',content=script);view(page);wait_current(page,0)
        page.wait_for_timeout(1000);assert current(page)=='0';page.locator('.bd [data-slide-index="1"]').click();wait_current(page,1);assert page.locator('.bd .bd-slide.is-outgoing').count()==0;page.close()
        for f in folder.iterdir():
            if f.is_file():f.unlink()
        page=b.new_page();page.set_content(bd.document());assert page.locator('.bd .bd-slide').count()==0 and page.locator('.bd .bd-slide-navigation').count()==0;page.close()
        (folder/'single.svg').write_text(svg('#324c40'));page=b.new_page();page.set_content(bd.document());page.add_script_tag(type='module',content=script);view(page);wait_current(page,0);assert page.locator('.bd .bd-slide-navigation').count()==0;page.close();b.close()
print('PASS PHP filename discovery, empty/single, reduced motion and manual selection')
