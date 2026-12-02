"""Isolated browser smoke test; never loads the landing or writes to its DB."""
import importlib.util
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

spec = importlib.util.spec_from_file_location('capture', Path(__file__).with_name('capture-heatmap-snapshots.py'))
c = importlib.util.module_from_spec(spec)
spec.loader.exec_module(c)
origin = 'http://127.0.0.1:8001'
assert c.local_origin(origin + '/') == origin
for invalid in ['https://example.com', 'http://localhost:8001/?x=1', 'http://127.0.0.1:8001/partner-console/', 'http://user@localhost:8001', 'http://localhost']:
    try:
        c.local_origin(invalid)
    except ValueError:
        continue
    raise AssertionError(invalid)
assert c.request_action(origin, origin + '/api/inquiries/index.php', 'POST', False) == 'block'
assert c.request_action(origin, origin + '/api/analytics/index.php', 'POST', True) == 'block'
assert c.request_action(origin, origin + '/api/inquiries/index.php', 'POST', True) == 'mock'
assert c.request_action(origin, 'https://example.com/image.png', 'GET', False) == 'block'
assert c.request_action(origin, origin + '/assets/css/main.css', 'GET', False) == 'allow'
print('PASS URL and network allowlist')
# Invoke the real guard with a fake request/route; no network is needed.
class FakeContext:
    def route(self, pattern, handler):
        self.handler = handler

class FakeRoute:
    def __init__(self, url, method):
        self.request = type('Request', (), {'url': url, 'method': method})()
        self.result = None
    def fulfill(self, **kwargs):
        self.result = kwargs
    def abort(self):
        self.result = 'blocked'
    def continue_(self):
        self.result = 'allowed'

state = {'mock': False, 'mocked': 0}
fake = FakeContext()
c.install_network_guard(fake, origin, state)
r = FakeRoute(origin + '/api/inquiries/index.php', 'POST')
fake.handler(r)
assert r.result == 'blocked'
state['mock'] = True
fake.handler(r)
assert r.result == {'status': 201, 'json': {'ok': True, 'reference': c.MOCK_REFERENCE}}
assert state['mocked'] == 1
r = FakeRoute(origin + '/api/analytics/index.php', 'POST')
fake.handler(r)
assert r.result == 'blocked'
print('PASS isolated receipt mock and blocked analytics (route simulation)')
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    executable = os.environ.get('PP_TEST_CHROMIUM')
    browser = pw.chromium.launch(**({'executable_path': executable} if executable else {}))
    context = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, service_workers='block')
    page = context.new_page()
    page.set_content('<html data-theme="dark"><body style="margin:0"><section id="faq" style="height:1000px;width:390px;background:#eee"><h2>Test section</h2></section></body></html>')
    manifest = {'snapshots': []}
    observe = "id=>{const r=document.getElementById(id).getBoundingClientRect();return {state:'default',theme:document.documentElement.dataset.theme,width:r.width,height:r.height,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},scrolls:[]}}"
    capture = c.Capture(page, 'mobile', 'dark', Path(tmp), manifest, observe, state)
    capture.take('faq', 'default')
    item = manifest['snapshots'][0]
    data = (Path(tmp) / item['file']).read_bytes()
    assert item['png'] == {'width': 390, 'height': 1000}
    assert item['sha256'] == c.digest(data) and c.png_size(data) == (390, 1000)
    assert item['overlay_eligible'] is False and item['coordinate_space'] == 'section-box'
    try:
        capture.take('faq', 'g0-q0')
    except RuntimeError:
        pass
    else:
        raise AssertionError('Unmatched state accepted')
    assert len(manifest['snapshots']) == 1
    print('PASS actual PNG, geometry, hash and state rejection')
    browser.close()
print('All isolated snapshot smoke checks passed.')
