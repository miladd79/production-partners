"""Integration test: use disposable local DB only. Creates two real test inquiries."""
import json, os, re, urllib.request, urllib.error, uuid
from urllib.parse import urlsplit
base=os.environ.get("PP_TEST_URL","http://127.0.0.1:8001").rstrip("/")
origin=urlsplit(base).scheme+"://"+urlsplit(base).netloc
if urlsplit(base).hostname not in ("127.0.0.1","localhost"): raise SystemExit("Loopback test only")
url=origin+"/api/inquiries/index.php"
def post(payload, orig=origin):
    r=urllib.request.Request(url,data=json.dumps(payload).encode(),headers={"Content-Type":"application/json","Origin":orig},method="POST")
    try:
        with urllib.request.urlopen(r,timeout=20) as f:return f.status,json.load(f)
    except urllib.error.HTTPError as e:return e.code,json.load(e)
p={"request_key":uuid.uuid4().hex,"name":"QA inquiry","email":"qa@example.invalid","brief":"Disposable integration test","services":["Print"],"attribution":{"source":"google","medium":"cpc","host":"www.google.ca"}}
code,a=post(p);assert code==201 and a["ok"] and re.fullmatch(r"PP-[0-9A-HJKMNP-TV-Z]{8}",a["reference"]),(code,a)
code,b=post(p);assert code==200 and b==a,(code,b)
assert post(dict(p,brief="different"))[0]==409
assert post(dict(p,request_key=uuid.uuid4().hex,email="bad"))[0]==422
assert post(p,"https://invalid.example")[0]==403
code,c=post(dict(p,request_key=uuid.uuid4().hex,services=[]));assert code==201 and c["reference"]!=a["reference"]
print("6 inquiry HTTP checks passed; 2 test inquiries stored.")
