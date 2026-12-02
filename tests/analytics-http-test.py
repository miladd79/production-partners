"""Disposable local DB only; test consent, dedupe, validation, withdrawal."""
import json, os, secrets, urllib.request, urllib.error
from urllib.parse import urlsplit
base=os.environ.get("PP_TEST_URL","http://127.0.0.1:8001").rstrip("/")
assert urlsplit(base).hostname in ("127.0.0.1","localhost")
origin=urlsplit(base).scheme+"://"+urlsplit(base).netloc
token=secrets.token_hex(32)
def post(action,**kwargs):
    r=urllib.request.Request(origin+"/api/analytics/index.php",data=json.dumps({"action":action,"token":token,**kwargs}).encode(),headers={"Origin":origin,"Content-Type":"application/json","User-Agent":"Mozilla/5.0 QA Firefox/123"},method="POST")
    try:
        with urllib.request.urlopen(r,timeout=20) as h:return h.status,json.load(h)
    except urllib.error.HTTPError as h:return h.code,json.load(h)
e={"id":secrets.token_hex(16),"page":secrets.token_hex(16),"seq":1,"type":"reach","section":"faq","state":"g0-q0","element":"section","viewport":"desktop","theme":"dark","layout":"pp-landing-13.4.1","x":None,"y":None,"metric":None,"offset":1000}
assert post("events",events=[e])[0]==410
try:
    browser=secrets.token_hex(32)
    assert post("grant",visitor=browser)[0]==200
    assert post("grant",visitor=browser)[0]==200
    assert post("grant",visitor=secrets.token_hex(32))[0]==410
    pv=dict(e,id=e["page"],type="page_view",section="page",state="default")
    assert post("events",events=[pv])==(200,{"ok":True,"accepted":1})
    assert post("events",events=[pv])==(200,{"ok":True,"accepted":0})
    assert post("events",events=[e])==(200,{"ok":True,"accepted":1})
    assert post("events",events=[e])==(200,{"ok":True,"accepted":0})
    assert post("events",events=[dict(e,typed_text="not allowed")])[0]==422
    assert post("revoke",visitor=browser)[0]==200
    assert post("events",events=[dict(e,id=secrets.token_hex(16))])[0]==410
    print("11 analytics HTTP checks passed.")
finally:post("revoke")
