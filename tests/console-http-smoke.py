"""Run against a disposable, freshly bootstrapped live console only.
Set PP_TEST_PASSWORD to the temporary CLI password, PP_TEST_USERNAME if not admin.
The test changes the password and prints the new one only on successful rotation.
Never run on production or an existing admin account.
"""
import os, re, secrets, urllib.request, urllib.parse, urllib.error, http.cookiejar
base=os.environ.get('PP_TEST_URL','http://127.0.0.1:8001/partner-console/')
assert urllib.parse.urlsplit(base).hostname in ('localhost','127.0.0.1'), 'local only'
user=os.environ.get('PP_TEST_USERNAME','admin'); temp=os.environ['PP_TEST_PASSWORD']
new=os.environ.get('PP_TEST_NEW_PASSWORD') or secrets.token_hex(20)
jar=http.cookiejar.CookieJar(); client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
def req(path='',data=None):
    try:
        with client.open(base+path, None if data is None else urllib.parse.urlencode(data).encode(),timeout=10) as r: return r.status,r.read().decode()
    except urllib.error.HTTPError as e: return e.code,e.read().decode()
def token(body): return re.search(r'name="csrf" value="([a-f0-9]{64})"',body).group(1)
def check(cond,label):
    if not cond: raise AssertionError(label)
    print('PASS',label)
status,body=req('?page=settings'); check(status==200 and 'Welcome back.' in body and 'Active sessions' not in body,'unauthenticated settings protected')
check(req('core.php')[0]==404,'direct core blocked')
check(req('live.php')[0]==404,'direct live blocked')
check(req('',{'action':'login','csrf':'bad','username':user,'password':temp})[0]==403,'CSRF rejected')
status,body=req('',{'action':'login','csrf':token(body),'username':user,'password':temp}); check(status==200 and 'Change the temporary password' in body,'first login forces password change')
check(req('',{'action':'theme','csrf':token(body),'theme':'light'})[0]==403,'forced rotation blocks changes')
# Print recovery value before modifying the disposable account, so a later test failure cannot lose it.
print('Disposable account new password (keep privately):',new,flush=True)
status,body=req('',{'action':'password','csrf':token(body),'current':temp,'new':new,'confirm':new}); check(status==200 and 'Sign in again' in body,'password rotated and session ended')
status,body=req('',{'action':'login','csrf':token(body),'username':user,'password':new}); check(status==200 and 'Workspace operational' in body,'new credential works')
status,body=req('?page=settings'); check(status==200 and 'Active sessions' in body,'authenticated settings')
# Normal profile update requires no password; sensitive update must not be applied before confirmation.
status,body=req('?page=settings',{'action':'profile','csrf':token(body),'username':user,'display_name':'QA Administrator','email':''})
check(status==200 and 'Account saved.' in body,'display name saved without password')
status,body=req('?page=settings',{'action':'profile','csrf':token(body),'username':user,'display_name':'QA Administrator','email':'qa@example.invalid'})
check(status==200 and 'Confirm account changes' in body,'sensitive change requires confirmation')
status,body=req('?page=settings',{'action':'profile_cancel','csrf':token(body)})
check(status==200 and 'Account changes cancelled.' in body and 'Confirm account changes' not in body,'cancel sensitive change')
status,body=req('?page=inquiries',{'action':'theme','csrf':token(body),'theme':'light'}); check(status==200 and 'data-theme="light"' in body and 'Inquiry inbox' in body,'persistent theme stays on current page')
status,body=req('',{'action':'logout','csrf':token(body)}); check(status==200 and 'Welcome back.' in body,'logout')
check(req('?page=settings')[0]==200 and 'Active sessions' not in req('?page=settings')[1],'logout protects settings')
