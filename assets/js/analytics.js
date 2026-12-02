// Phase 13.4.3: browser-scoped visitor estimate, one view per document, existing collection gates.
(()=>{
 const root=document.documentElement,box=document.querySelector('#pp-analytics-choice'),trigger=document.querySelector('#pp-an-trigger');
 if(!box||!trigger)return;
 const enabled=root.dataset.analyticsEnabled==='1'&&navigator.globalPrivacyControl!==true&&!navigator.webdriver;
 const localAuto=root.dataset.analyticsLocalAuto==='1'&&['localhost','127.0.0.1'].includes(location.hostname);
 const productionAuto=root.dataset.analyticsProductionAuto==='1'&&location.protocol==='https:'&&!localAuto;
 const auto=localAuto||productionAuto;
 const optoutKey='pp-analytics-optout-v1';
 let optedOut=false;try{optedOut=localStorage.getItem(optoutKey)==='1';}catch{}
 const visitorKey='pp-analytics-browser-v1',approvalKey='pp-analytics-metrics-optin-v1';
 let visitor=null,documentPage='',documentViewSent=false;
 const key='pp-analytics-tab-v1',allow=box.querySelector('#pp-an-allow'),decline=box.querySelector('#pp-an-decline'),status=box.querySelector('#pp-an-status');
 const registry=['hero-experience','beyond-design','why-partner','white-label-partnership','how-we-work','testimonials','faq','project-handoff','site-footer'];
 const sectionSelector=registry.map(id=>'#'+id).join(',');
 const random=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('');
 let saved='';try{saved=sessionStorage.getItem(key)||'';}catch{}
 const savedMatch=/^(?:(pending|withdraw|expired|paused):)?([a-f0-9]{64})$/.exec(saved);
 let permission=savedMatch?.[1]||'',token=savedMatch?.[2]||'',active=false,busy=false,generation=0,queue=[],seq=0,page='',started=0,lastActivity=0,lastTick=0,lastPointer=0,lastFlush=0,timer=0,flushing=false,source=null,abort=null,retryAt=0;
 const reached=new Set(),progress=new Map(),states=new Map();
 function browserVisitor(create=false){
  try{
   const saved=JSON.parse(localStorage.getItem(visitorKey)||'null');
   if(saved&&/^[a-f0-9]{64}$/.test(saved.id||'')&&Number.isFinite(saved.expires)&&saved.expires>Date.now())return saved.id;
   if(!create)return null;
   const record={id:random(32),expires:Date.now()+90*86400000};
   localStorage.setItem(visitorKey,JSON.stringify(record));
   return JSON.parse(localStorage.getItem(visitorKey)||'null')?.id===record.id?record.id:null;
  }catch{return null;}
 }
 const persist=v=>{try{sessionStorage.setItem(key,v);}catch{}};
 const saveOptout=value=>{optedOut=value;try{if(value)localStorage.setItem(optoutKey,'1');else localStorage.removeItem(optoutKey);}catch{}};
 const remember=mode=>{permission=mode;persist(token?(mode?mode+':':'')+token:'declined');};
 const consentUI=open=>{box.hidden=localAuto||!open;trigger.setAttribute('aria-expanded',String(!localAuto&&open));};
 const showStatus=text=>{status.textContent=text;};
 const viewport=()=>innerWidth<768?'mobile':innerWidth<1024?'tablet':'desktop';
 const theme=()=>root.dataset.theme==='dark'?'dark':'light';
 const visible=()=>!document.hidden&&document.hasFocus();
 const overlay=()=>document.querySelector('dialog[open]')||root.hasAttribute('data-portfolio-open')||!box.hidden;
 const int=(v,min,max)=>Math.max(min,Math.min(max,Math.round(v)));
 function readSource(){
  const p=new URLSearchParams(location.search);
  const labels={google:'Google',bing:'Bing',duckduckgo:'DuckDuckGo',yahoo:'Yahoo',instagram:'Instagram',facebook:'Facebook',fb:'Facebook',linkedin:'LinkedIn',tiktok:'TikTok',youtube:'YouTube',whatsapp:'WhatsApp',telegram:'Telegram',chatgpt:'ChatGPT','chatgpt.com':'ChatGPT',openai:'ChatGPT',newsletter:'Newsletter',email:'Email',direct:'Direct / unknown',x:'X',twitter:'X'};
  const domains={'google.com':'Google','google.ca':'Google','google.co.uk':'Google','bing.com':'Bing','duckduckgo.com':'DuckDuckGo','yahoo.com':'Yahoo','instagram.com':'Instagram','facebook.com':'Facebook','fb.com':'Facebook','linkedin.com':'LinkedIn','tiktok.com':'TikTok','youtube.com':'YouTube','youtu.be':'YouTube','whatsapp.com':'WhatsApp','t.me':'Telegram','telegram.org':'Telegram','chatgpt.com':'ChatGPT','x.com':'X','twitter.com':'X','t.co':'X'};
  const raw=(p.get('utm_source')||'').slice(0,64).trim().toLowerCase();
  const medium=(p.get('utm_medium')||'').slice(0,32).trim().toLowerCase();
  let label='Direct / unknown';
  if(raw)label=Object.hasOwn(labels,raw)?labels[raw]:'Tagged campaign';
  else try{
   const r=new URL(document.referrer);
   if(/^https?:$/.test(r.protocol)&&r.origin!==location.origin){label='Referral';for(const [domain,name] of Object.entries(domains)){if(r.hostname===domain||r.hostname.endsWith('.'+domain)){label=name;break;}}}
  }catch{}
  return {label,medium:['organic','cpc','ppc','paid','paid_social','social','email','referral','display','affiliate','sms','qr','video'].includes(medium)?medium:null};
 }
 function state(el){
  switch(el.id){
   case 'hero-experience':{const p=window.__PP_HERO__?.progress;return Number.isFinite(p)?'p'+int(p*10,0,10):'default';}
   case 'why-partner':return ['print','fabricate','install'].includes(el.dataset.wpActive)?el.dataset.wpActive:'default';
   case 'how-we-work':{const i=el.querySelector('[data-hww-go][aria-current="step"]')?.dataset.hwwGo;return /^[0-3]$/.test(i||'')?'a'+(Number(i)+1):'default';}
   case 'testimonials':return /^r[0-7]-s[124]$/.test(el.dataset.analyticsPage||'')?el.dataset.analyticsPage:'default';
   case 'faq':{const g=el.querySelector('[data-group][aria-pressed="true"]')?.dataset.group;const q=el.querySelector('[data-set]:not([hidden]) [data-question][aria-expanded="true"]')?.dataset.question;return /^[0-3]$/.test(g||'')?'g'+g+'-q'+(/^[0-2]$/.test(q||'')?q:'none'):'default';}
   case 'project-handoff':return /^([1-4])$/.test(el.dataset.stepCurrent||'')?'step'+el.dataset.stepCurrent:'step1';
   default:return 'default';
  }
 }
 function enqueue(type,el,extra={}){
  if(!active||queue.length>=120||performance.now()-started>86400000)return;
  queue.push({id:random(16),page,seq:++seq,type,section:el.id,state:state(el),element:'section',viewport:viewport(),theme:theme(),layout:'pp-landing-13.4.1',x:null,y:null,metric:null,offset:int(performance.now()-started,0,86400000),...extra});
 }
 function position(e,el){
  const r=el.getBoundingClientRect();if(!r.width||!r.height||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return null;
  return {x:int((e.clientX-r.left)/r.width*100,0,100),y:int((e.clientY-r.top)/r.height*100,0,100)};
 }
 function element(e,el){
  const t=e.target;if(!t.closest)return null;
  if(t.closest('input,textarea,select,label,[contenteditable],dialog,#pp-analytics-choice,#pp-an-trigger'))return null;
  if(el.id==='project-handoff'){
   const b=t.closest('button');if(!b)return null;
   if(b.matches('[data-service]'))return 'inquiry-service';
   if(b.type==='submit'&&b.closest('[data-step="2"]'))return 'inquiry-review';
   return {'pp-ph-continue':'inquiry-continue','pp-ph-back':'inquiry-back','pp-ph-edit':'inquiry-edit','pp-ph-send':'inquiry-send','pp-ph-review':'inquiry-review','pp-ph-view-receipt':'inquiry-received'}[b.id]||null;
  }
  if(t.closest('form'))return null;
  if(el.id==='why-partner'&&t.closest('[data-wp-tab]'))return 'service-tab';
  if(el.id==='how-we-work'&&t.closest('[data-hww-go],[data-hww-prev],[data-hww-next]'))return 'stage-nav';
  if(el.id==='testimonials'&&t.closest('[data-ts-prev],[data-ts-next]'))return 'review-nav';
  if(el.id==='faq'&&t.closest('[data-group]'))return 'faq-nav';
  if(el.id==='faq'&&t.closest('[data-question]'))return 'faq-question';
  return 'section';
 }
 function click(e){
  if(!active||!visible()||overlay()||!e.isTrusted)return;
  const el=e.target.closest?.(sectionSelector);if(!el)return;
  const target=element(e,el);if(!target)return;
  const extra={element:target};
  if(!['hero-experience','project-handoff'].includes(el.id)){if(e.detail===0)return;const p=position(e,el);if(!p)return;Object.assign(extra,p);}
  enqueue('click',el,extra);
 }
 function pointer(e){
  if(!active||!visible()||overlay()||!e.isTrusted||e.pointerType!=='mouse'||performance.now()-lastPointer<500)return;
  const el=e.target.closest?.(sectionSelector);if(!el||['hero-experience','project-handoff'].includes(el.id)||!element(e,el))return;
  const p=position(e,el);if(!p)return;lastPointer=performance.now();lastActivity=lastPointer;enqueue('pointer',el,p);
 }
 function interact(e){if(active&&e.isTrusted&&visible()&&!overlay())lastActivity=performance.now();}
 function sample(){
  if(!active)return;
  const now=performance.now(),dt=Math.min(5000,Math.max(0,Math.round(now-lastTick)));lastTick=now;
  if(!visible()||overlay())return;
  let dominant=null,area=0;
  for(const id of registry){
   const el=document.getElementById(id);if(!el)continue;
   const r=el.getBoundingClientRect(),h=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));
   if(!r.height||h<Math.min(60,r.height*.15))continue;
   const k=id+'|'+viewport()+'|'+theme(),s=state(el);
   if(!reached.has(k)){reached.add(k);enqueue('reach',el);}
   if(states.get(k)!==s){states.set(k,s);if(s!=='default')enqueue('state',el);}
   const d=id==='hero-experience'?(/^p\d+$/.test(s)?Number(s.slice(1)):null):int(Math.floor((Math.min(r.bottom,innerHeight)-r.top)/r.height*10),0,10);
   if(d!==null&&d>(progress.get(k)??-1)){progress.set(k,d);enqueue('scroll',el,{metric:d});}
   if(h>area){area=h;dominant=el;}
  }
  if(dominant&&dt>0&&now-lastActivity<=30000)enqueue('engagement',dominant,{metric:dt});
 }
 async function post(payload,keepalive=false,signal){
  const r=await fetch('/api/analytics/index.php',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),keepalive,signal});
  if(!r.ok){const err=Error('Analytics request not confirmed');err.status=r.status;throw err;}
  const data=await r.json();if(data.ok!==true)throw Error('Analytics request not confirmed');return data;
 }
 function timed(payload){const c=new AbortController(),t=setTimeout(()=>c.abort(),10000);return post(payload,false,c.signal).finally(()=>clearTimeout(t));}
 function stop(){active=false;documentViewSent=false;generation++;clearInterval(timer);timer=0;queue=[];abort?.abort();abort=null;flushing=false;reached.clear();progress.clear();states.clear();}
 async function flush(keepalive=false){
  if(!active||flushing||!queue.length||performance.now()<retryAt)return;
  const stamp=generation,batch=queue.slice(0,40);flushing=true;abort=new AbortController();const c=abort,t=setTimeout(()=>c.abort(),10000);
  try{
   await post({action:'events',token,events:batch,source},keepalive,c.signal);
   if(stamp===generation){queue.splice(0,batch.length);lastFlush=performance.now();}
  }catch(e){
   if(stamp===generation){
    if(e.status===410){stop();remember('expired');showStatus('Analytics authorization expired. Enable again or disable.');if(auto&&!optedOut)void grant();}
    else if(e.status===403||e.status===422){stop();remember('paused');showStatus('Analytics paused. Your project inquiry is unaffected.');}
    else retryAt=performance.now()+(e.status===429?60000:15000);
   }
  }finally{clearTimeout(t);if(stamp===generation){flushing=false;abort=null;}}
 }
 function start(){
  if(!enabled||active)return;
  active=true;generation++;page=documentPage||(documentPage=random(16));source=readSource();started=lastTick=performance.now();lastActivity=-Infinity;lastFlush=started;retryAt=0;lastPointer=0;
  consentUI(false);
  if(!documentViewSent){enqueue('page_view',{id:'page'},{id:page});documentViewSent=true;}
  sample();void flush();timer=setInterval(()=>{sample();if(queue.length>=20||performance.now()-lastFlush>=10000)void flush();},5000);
 }
 function setBusy(v){busy=v;allow.disabled=v;decline.disabled=v;allow.hidden=!enabled||permission==='withdraw';}
 async function grant(){
  if(busy||!enabled||active||permission==='withdraw'||(!localAuto&&optedOut))return;
  setBusy(true);showStatus('Saving your choice…');
  try{
   if(permission==='expired'&&token){token='';}
   visitor=browserVisitor(true);
   if(!token)token=random(32);remember('pending');
   try{await timed({action:'grant',token,visitor});}catch(e){if(e.status!==410)throw e;token=random(32);remember('pending');await timed({action:'grant',token,visitor});}
   if(!localAuto&&optedOut){remember('withdraw');setBusy(false);await withdraw();return;}
   remember('');start();showStatus('Analytics enabled.');
  }catch(e){if(e.status===410){remember('expired');showStatus('Permission expired. Allow again to renew, or withdraw.');}else showStatus('Could not enable analytics. You may decline or retry.');}
  finally{setBusy(false);}
 }
 async function withdraw(){
  if(busy)return;stop();if(!localAuto)saveOptout(true);if(token)remember('withdraw');setBusy(true);
  try{visitor=visitor||browserVisitor(false);if(token||visitor){await timed({action:'revoke',token:token||random(32),visitor});token='';}try{localStorage.removeItem(visitorKey);sessionStorage.removeItem(approvalKey);}catch{}visitor=null;remember('');showStatus('Analytics disabled.');consentUI(false);}
  catch{showStatus('Collection stopped. Deletion not confirmed; retry withdrawal.');}
  finally{setBusy(false);}
 }
 allow.hidden=!enabled||permission==='withdraw';
 if(!enabled&&!token&&!browserVisitor(false))return;
 if(!globalThis.crypto?.getRandomValues||!window.fetch||!window.AbortController)return;
 trigger.hidden=localAuto;
 const footer=document.querySelector('#pp-an-footer');if(footer)footer.hidden=localAuto;
 trigger.addEventListener('click',()=>consentUI(box.hidden));
 allow.addEventListener('click',()=>{if(active){consentUI(false);return;}saveOptout(false);try{sessionStorage.setItem(approvalKey,'1');}catch{}void grant();});
 decline.addEventListener('click',()=>void withdraw());
 document.addEventListener('click',click,true);
 document.addEventListener('pointermove',pointer,{passive:true});
 for(const name of ['pointerdown','wheel','scroll','keydown','touchstart'])window.addEventListener(name,interact,{passive:true,capture:true});
 document.addEventListener('visibilitychange',()=>{lastTick=performance.now();if(document.hidden)void flush(true);});
 window.addEventListener('pagehide',()=>void flush(true));
 // Consent is tab-scoped and expires at the server, not a persistent tracking cookie.
 // Never open a privacy panel automatically, including error states.
 consentUI(false);
 let manualApproved=false;try{manualApproved=sessionStorage.getItem(approvalKey)==='1';}catch{}
 if((token||browserVisitor(false))&&(permission==='withdraw'||(!localAuto&&optedOut)))void withdraw();
 else if(enabled&&(localAuto||(!optedOut&&saved!=='declined'&&(productionAuto||(token&&!permission&&manualApproved)))))void grant();
 else if(optedOut||saved==='declined')showStatus('Analytics disabled.');
 window.addEventListener('storage',e=>{
  if(e.key===optoutKey&&!localAuto&&e.newValue==='1'){
   optedOut=true;stop();if(token||visitor||browserVisitor(false)){if(token)remember('withdraw');void withdraw();}
  }
 });
})();
