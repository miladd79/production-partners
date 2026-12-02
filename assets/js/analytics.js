// Phase 13.5.2: independent hero and selected-work reporting without changing scroll motion.
(()=>{
 if(document.documentElement.dataset.heatmapPreview==='1'||window.top!==window.self)return;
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
 const registry=['site-header','hero-intro','work-section','beyond-design','why-partner','white-label-partnership','how-we-work','testimonials','faq','project-handoff','site-footer'];
 const sectionSelector=registry.map(id=>'#'+id).join(',');
 const random=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('');
 let saved='';try{saved=sessionStorage.getItem(key)||'';}catch{}
 const savedMatch=/^(?:(pending|withdraw|expired|paused):)?([a-f0-9]{64})$/.exec(saved);
 let permission=savedMatch?.[1]||'',token=savedMatch?.[2]||'',active=false,busy=false,generation=0,queue=[],seq=0,page='',started=0,lastActivity=0,lastTick=0,lastPointer=0,lastFlush=0,timer=0,flushing=false,source=null,abort=null,retryAt=0;
 const reached=new Set(),progress=new Map(),states=new Map();
 let lastMeasured=null,stageKey='',stageTimer=0;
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
 // The controller's gallery morph and heading begin at 0.736 (hero-motion-config.js).
 // This is an analytics-only boundary, not a change to the animation timeline.
 const WORK_START=0.736;
 const sharedIds=['hero-intro','work-section'];
 const isShared=id=>sharedIds.includes(id);
 function stageRegion(p){return p<WORK_START?'hero-intro':'work-section';}
 function stageState(id,p){return 'p'+(id==='hero-intro'?int(p*10,0,7):int(p*10,8,10));}
 function visibleHeight(r){return Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));}
 function sectionObservation(el){
  const h=window.__PP_HERO__;
  if(isShared(el.id)&&h?.motion){
   const p=h.progress;
   if(!Number.isFinite(p)||stageRegion(p)!==el.id)return null;
   const r=h.stage.getBoundingClientRect(),track=h.track.getBoundingClientRect();
   // The opaque Beyond section covers the settled sticky gallery.
   const cover=h.beyond?.getBoundingClientRect().top??Infinity;
   const height=Math.max(0,Math.min(r.bottom,track.bottom,innerHeight,cover)-Math.max(r.top,track.top,0));
   if(!r.height||height<Math.min(60,r.height*.15))return null;
   const local=el.id==='hero-intro'?p/WORK_START:(p-WORK_START)/(1-WORK_START);
   return {height,depth:int(Math.floor(local*10),0,10)};
  }
  const r=el.getBoundingClientRect(),height=visibleHeight(r);
  if(!r.height||height<Math.min(60,r.height*.15))return null;
  return {height,depth:int(Math.floor((Math.min(r.bottom,innerHeight)-r.top)/r.height*10),0,10)};
 }
 function interactionSection(target){
  const el=target.closest?.(sectionSelector);
  const h=window.__PP_HERO__;
  if(h?.motion&&target.closest?.('#hero-stage')){
   const owner=document.getElementById(stageRegion(h.progress));
   if(!owner||!sectionObservation(owner)||(el&&el!==owner))return null;
   return owner;
  }
  return el&&(!isShared(el.id)||sectionObservation(el))?el:null;
 }
 function state(el){
  switch(el.id){
   case 'site-header':return el.classList.contains('is-menu-open')?'menu-open':'default';
   case 'hero-experience':{const p=window.__PP_HERO__?.progress;return Number.isFinite(p)?'p'+int(p*10,0,10):'default';} // shared visual reference only, never emitted by registry
   case 'hero-intro':case 'work-section':{const h=window.__PP_HERO__;return h?.motion&&Number.isFinite(h.progress)?stageState(el.id,h.progress):'default';}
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
 // Reuse the existing state events at real form transitions.
 window.PPInquiryAnalytics=Object.freeze({
  context(){return active&&enabled&&!optedOut&&token&&page?{token,page}:null;},
  step(step){
   if(!active||!enabled||optedOut||!visible()||![2,3,4].includes(step))return;
   const el=document.getElementById('project-handoff');if(!el||state(el)!=='step'+step)return;
   const k=el.id+'|'+viewport()+'|'+theme();
   if(!reached.has(k)){reached.add(k);enqueue('reach',el);}
   if(states.get(k)!=='step'+step){states.set(k,'step'+step);enqueue('state',el);}
   void flush();
  }
 });
 function geometryKey(el,r){
  const parts=[innerWidth,innerHeight,r.width,r.height];
  const nested=[...el.querySelectorAll('.hww-board,.pp-faq-category-grid,.wp-tabs')];
  if(nested.length>8)return null;
  for(const n of nested)parts.push(n.scrollLeft,n.clientWidth,n.scrollWidth);
  const values=parts.map(v=>Math.round(v));
  if(values.some(v=>!Number.isInteger(v)||v<0||v>30000)||values.slice(0,4).some(v=>v<1))return null;
  return 'v1:'+values.join(':');
 }
 function position(e,el){
  const r=el.getBoundingClientRect();if(!r.width||!r.height||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return null;
  const fx=(e.clientX-r.left)/r.width,fy=(e.clientY-r.top)/r.height;
  const geometry=geometryKey(el,r);if(!geometry)return null;
  return {x:int(fx*100,0,100),y:int(fy*100,0,100),x_bp:int(fx*10000,0,10000),y_bp:int(fy*10000,0,10000),geometry};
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
  if(el.id==='site-header'){
   if(t.closest('.menu-toggle'))return 'header-menu';
   if(t.closest('.theme-toggle'))return 'header-theme';
   if(t.closest('.brand'))return 'header-brand';
   if(t.closest('.header-cta'))return 'header-contact';
   if(t.closest('a[href="#main"]'))return 'header-home';
   if(t.closest('a[href="#selected-work"]'))return 'header-work';
   if(t.closest('a[href="#why-partner"]'))return 'header-capabilities';
   if(t.closest('a[href="#white-label-partnership"]'))return 'header-partnership';
   if(t.closest('a[href="#how-we-work"]'))return 'header-process';
    if(t.closest('a[href="#testimonials"]'))return 'header-reviews';
   if(t.closest('.nav-external'))return 'header-website';
  }
  if(el.id==='hero-intro'){
   if(t.closest('a.button-cta-primary[href="#project-handoff"]'))return 'hero-project-cta';
   if(t.closest('a.text-link[href="#selected-work"]'))return 'hero-explore-work';
   if(t.closest('a.scroll-link[href="#selected-work"]'))return 'hero-scroll-explore';
   if(t.closest('#hero-video-toggle'))return 'hero-video-toggle';
  }
  if(el.id==='work-section'){const card=t.closest('.project-card');if(card&&/^[0-4]$/.test(card.dataset.index||''))return 'work-card-'+(Number(card.dataset.index)+1);}
  if(el.id==='why-partner'&&t.closest('[data-wp-tab]'))return 'service-tab';
  if(el.id==='how-we-work'&&t.closest('[data-hww-go],[data-hww-prev],[data-hww-next]'))return 'stage-nav';
  if(el.id==='testimonials'&&t.closest('[data-ts-prev],[data-ts-next]'))return 'review-nav';
  if(el.id==='faq'&&t.closest('[data-group]'))return 'faq-nav';
  if(el.id==='faq'&&t.closest('[data-question]'))return 'faq-question';
  return 'section';
 }
 function click(e){
  if(e.target instanceof Element&&e.target.closest('[data-pp-chat]'))return;
  if(!active||!visible()||overlay()||!e.isTrusted)return;
  const el=interactionSection(e.target);if(!el)return;
  const target=element(e,el);if(!target)return;
  const extra={element:target};
  if(!isShared(el.id)&&el.id!=='project-handoff'&&!(el.id==='site-header'&&state(el)==='menu-open')){if(e.detail===0)return;const p=position(e,el);if(!p)return;Object.assign(extra,p);}
  Object.assign(extra,window.PPHeatmapAnchors?.sample(el,e.target,e.clientX,e.clientY)||{});
  if(isShared(el.id)||el.id==='site-header')observeSection(el,sectionObservation(el));
  enqueue('click',el,extra);
 }
 function pointer(e){
  if(e.target instanceof Element&&e.target.closest('[data-pp-chat]'))return;
  if(!active||!visible()||overlay()||!e.isTrusted||e.pointerType!=='mouse'||performance.now()-lastPointer<500)return;
  const el=interactionSection(e.target);if(!el||isShared(el.id)||el.id==='project-handoff'||(el.id==='site-header'&&state(el)==='menu-open')||!element(e,el))return;
  const p=position(e,el);if(!p)return;lastPointer=performance.now();lastActivity=lastPointer;enqueue('pointer',el,{...p,...(window.PPHeatmapAnchors?.sample(el,e.target,e.clientX,e.clientY)||{})});
 }
 function interact(e){if(active&&e.isTrusted&&visible()&&!overlay())lastActivity=performance.now();}
 function observeSection(el,observation){
  if(!observation)return;
  const k=el.id+'|'+viewport()+'|'+theme(),s=state(el);
  if(!reached.has(k)){reached.add(k);enqueue('reach',el);}
  if(states.get(k)!==s){states.set(k,s);if(s!=='default')enqueue('state',el);}
  const d=el.id==='site-header'?null:observation.depth;
  if(d!==null&&d>(progress.get(k)??-1)){progress.set(k,d);enqueue('scroll',el,{metric:d});}
 }
 function sample(){
  if(!active)return;
  const now=performance.now(),dt=Math.min(5000,Math.max(0,Math.round(now-lastTick)));lastTick=now;
  if(!visible()||overlay()){lastMeasured=null;return;}
  // Attribute elapsed time to the previous measured owner, never both shared sections.
  if(lastMeasured&&dt>0&&now-lastActivity<=30000)enqueue('engagement',lastMeasured.el,{metric:dt,state:lastMeasured.state,viewport:lastMeasured.viewport,theme:lastMeasured.theme});
  let dominant=null,area=0,nextStage='';
  for(const id of registry){
   const el=document.getElementById(id);if(!el)continue;
   const observation=sectionObservation(el);if(!observation)continue;
   observeSection(el,observation);
   if(isShared(id))nextStage+=id+'|'+state(el)+';';
   if(id!=='site-header'&&observation.height>area){area=observation.height;dominant=el;}
  }
  stageKey=nextStage;
  lastMeasured=dominant?{el:dominant,state:state(dominant),viewport:viewport(),theme:theme()}:null;
 }
 function scheduleStageSample(){
  if(!active||stageTimer)return;
  stageTimer=setTimeout(()=>{
   stageTimer=0;if(!active||!visible()||overlay())return;
   const next=sharedIds.map(id=>document.getElementById(id)).filter(el=>el&&sectionObservation(el)).map(el=>el.id+'|'+state(el)+';').join('');
   if(next!==stageKey)sample();
  },150);
 }
 async function post(payload,keepalive=false,signal){
  const r=await fetch('/api/analytics/index.php',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),keepalive,signal});
  if(!r.ok){const err=Error('Analytics request not confirmed');err.status=r.status;throw err;}
  const data=await r.json();if(data.ok!==true)throw Error('Analytics request not confirmed');return data;
 }
 function timed(payload){const c=new AbortController(),t=setTimeout(()=>c.abort(),10000);return post(payload,false,c.signal).finally(()=>clearTimeout(t));}
 function stop(){active=false;documentViewSent=false;generation++;clearTimeout(stageTimer);stageTimer=0;lastMeasured=null;stageKey='';clearInterval(timer);timer=0;queue=[];abort?.abort();abort=null;flushing=false;reached.clear();progress.clear();states.clear();}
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
 window.addEventListener('scroll',scheduleStageSample,{passive:true});
 window.addEventListener('blur',()=>{lastTick=performance.now();lastMeasured=null;});
 window.addEventListener('focus',()=>{lastTick=performance.now();lastMeasured=null;scheduleStageSample();});
 document.addEventListener('visibilitychange',()=>{lastTick=performance.now();lastMeasured=null;if(document.hidden)void flush(true);else scheduleStageSample();});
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
