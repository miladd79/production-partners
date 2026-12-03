/* Shared chat notifications: no private data in desktop alerts or local preferences. */
(()=>{
 const SOURCE='/assets/audio/chat-receive.mp3?v=14.3.4.1';
 const normalize=v=>typeof v==='string'&&/^(0|[1-9]\d{0,19})$/.test(v)?v:null;
 const greater=(a,b)=>a.length>b.length||(a.length===b.length&&a>b);
 function tracker(onNew){
  let high=null;
  return (value,source)=>{const next=normalize(value);if(next===null)return false;if(high===null){high=next;return false;}if(!greater(next,high))return false;high=next;onNew(next,source);return true;};
 }
 const admin=/^\/partner-console(?:\/|$)/.test(location.pathname),scope=admin?'admin':'visitor';
 const baseTitle=document.title,storageKey='pp-chat-notify-v2:'+scope,markKey=storageKey+':last';
 const defaults={sound:true,background:true,title:true,desktop:false};
 function stored(){try{const p=JSON.parse(localStorage.getItem(storageKey)||'{}');return Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,typeof p?.[k]==='boolean'?p[k]:v]));}catch{return {...defaults};}}
 let prefs=admin?stored():{...defaults,desktop:true},unread=0,context=null,buffer=null,loading=null,soundFile=null,pendingSound=null,lastPlayed=0,active=false,pushActive=false,reg=null,checking=false,lastCheck=0,apiState=null,stopped=false,desktopBusy=false,visitorPrompted=false;
 const endpoint=admin?'/partner-console/chat-api.php?mode=push':'/api/chat/index.php?mode=push';
 const workerPath=admin?'/partner-console/chat-push-sw.js':'/chat-push-sw.js',workerScope=admin?'/partner-console/':'/';
 const permission=()=>typeof Notification==='undefined'?'unsupported':Notification.permission;
 const desktopSupported=()=>window.isSecureContext&&typeof Notification!=='undefined';
 const pushSupported=()=>desktopSupported()&&'serviceWorker' in navigator&&'PushManager' in window;
 const feedback=t=>document.querySelectorAll('[data-pn-feedback]').forEach(n=>n.textContent=t);
 function updateTitle(){document.title=prefs.title&&unread>0?'('+ (unread>99?'99+':unread)+') '+baseTitle:baseTitle;}
 function setUnread(n){unread=Number.isSafeInteger(n)&&n>=0?n:0;updateTitle();if(admin){const link=document.querySelector('.live-side a[href="?page=chat"]');if(link){let badge=link.querySelector('[data-chat-unread]');if(unread){if(!badge){badge=document.createElement('span');badge.className='crm-count';badge.setAttribute('data-chat-unread','');link.append(badge);}badge.textContent=String(unread);}else badge?.remove();}const mobile=document.querySelector('[data-pp-mobile-chat]');if(mobile){const count=mobile.querySelector('[data-pp-mobile-unread]');if(count){count.hidden=unread===0;count.textContent=unread>99?'99+':String(unread);}mobile.setAttribute('aria-label','Live Chat'+(unread?', '+unread+' unread messages':''));}}}
 function syncUI(){
  if(!admin){updateTitle();return;}
  document.querySelectorAll('[data-pn-pref]').forEach(n=>{n.checked=!!prefs[n.dataset.pnPref];});
  document.querySelectorAll('[data-pn-desktop]').forEach(n=>{
   n.disabled=desktopBusy||!desktopSupported()||(!admin&&!active);n.textContent=desktopBusy?'Working…':prefs.desktop&&permission()==='granted'?'Disable desktop notifications':'Enable desktop notifications';
  });
  document.querySelectorAll('[data-pn-retry]').forEach(n=>{n.hidden=!(prefs.desktop&&permission()==='granted'&&!pushActive&&pushSupported()&&(admin||active));n.disabled=desktopBusy;});
  document.querySelectorAll('[data-pn-state]').forEach(n=>{n.dataset.state=pushActive?'push':prefs.desktop&&permission()==='granted'?'browser':'off';n.textContent=pushActive?'Web Push enabled':prefs.desktop&&permission()==='granted'?'Browser alerts enabled':permission()==='denied'?'Blocked by browser':!desktopSupported()?'Not supported':'Desktop alerts off';});
  document.querySelectorAll('[data-pn-audio]').forEach(n=>{const ready=context?.state==='running'&&!!buffer;const label=!prefs.sound?'Message sound disabled in Settings':ready?'Message sound enabled':'Enable message sound';n.dataset.ready=String(ready);n.dataset.soundOff=String(!prefs.sound);n.setAttribute('aria-label',label);n.setAttribute('title',label);n.disabled=!prefs.sound;});
  updateTitle();
 }
 function save(){try{localStorage.setItem(storageKey,JSON.stringify(prefs));}catch{}syncUI();}
 function preload(){
  if(!soundFile)soundFile=fetch(SOURCE,{cache:'force-cache',credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('Sound unavailable');return r.arrayBuffer();}).catch(()=>{soundFile=null;return null;});
  return soundFile;
 }
 function unlock(){
  const Context=window.AudioContext||window.webkitAudioContext;if(!Context||!prefs.sound)return;
  try{
   context??=new Context();if(context.state!=='running')context.resume().then(()=>{syncUI();flushSound();}).catch(()=>{});
   if(!buffer&&!loading)loading=preload().then(data=>data?context.decodeAudioData(data.slice(0)):null).then(data=>{buffer=data;}).catch(()=>{}).finally(()=>{loading=null;syncUI();flushSound();});
   else{syncUI();flushSound();}
  }catch{}
 }
 function play(){
  if(!prefs.sound||!context||context.state!=='running'||!buffer)return false;
  const now=performance.now();if(now-lastPlayed<1500&&lastPlayed!==0)return true;
  try{const source=context.createBufferSource(),gain=context.createGain();source.buffer=buffer;gain.gain.value=.65;source.connect(gain);gain.connect(context.destination);source.onended=()=>{source.disconnect();gain.disconnect();};source.start();lastPlayed=now;return true;}catch{return false;}
 }
 function flushSound(){
  if(!pendingSound||!prefs.sound||context?.state!=='running'||!buffer)return;
  const item=pendingSound;pendingSound=null;if(Date.now()-item.at>60000)return;
  claim(item.id,play,markKey+':sound');
 }
 function queueSound(id){if(!prefs.sound)return;pendingSound={id,at:Date.now()};flushSound();}
 function inChat(){return new URLSearchParams(location.search).get('page')==='chat';}
 function toast(){
  if(!admin||document.hidden||inChat())return;
  const node=document.querySelector('[data-pn-inbox-toast]');if(!node)return;
  node.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>{node.hidden=true;},8000);
 }
 function openChat(){if(admin){location.assign('/partner-console/?page=chat');}else window.dispatchEvent(new Event('pp-chat-open'));}
 function browserAlert(id,test=false){
  if(!desktopSupported()||permission()!=='granted')return;
  const title='I as Idea — '+(admin?'Partner Console':'Support');
  const options={body:test?'Notification test successful.':'You have a new chat message.',tag:'pp-chat-'+scope+'-'+id,data:{url:admin?'/partner-console/?page=chat':'/?chat=open'}};
  if(reg?.active&&typeof reg.showNotification==='function'){reg.showNotification(title,options).catch(()=>{});return;}
  try{const n=new Notification(title,options);n.onclick=()=>{n.close();window.focus();openChat();};}catch{}
 }
 function claim(id,fn,key=markKey){
  const run=()=>{try{const prior=normalize(localStorage.getItem(key));if(prior!==null&&!greater(id,prior))return;}catch{}
   if(fn()===false)return;try{localStorage.setItem(key,id);}catch{}};
  if(navigator.locks?.request)navigator.locks.request(key,run).catch(()=>{});else run();
 }
 const observe=tracker((id,source)=>{
  queueSound(id);
  if(admin&&!document.hidden)toast();
  if(source!=='push'&&prefs.desktop&&permission()==='granted'&&!pushActive&&((document.hidden&&prefs.background)||(admin&&!inChat())))claim(id,()=>browserAlert(id));
 });
 async function requestPush(method='GET',data=null){
  const opts={method,credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}};
  if(data){opts.headers['Content-Type']='application/json';opts.body=JSON.stringify({...data,...(admin?{csrf:apiState?.csrf}:{})});}
  const response=await fetch(endpoint,opts);if(!response.ok){const e=Error('Push service unavailable.');e.status=response.status;throw e;}return response.json();
 }
 async function registration(create=false){
  if(!pushSupported())return null;
  const existing=await navigator.serviceWorker.getRegistration(workerScope);
  if(existing&&new URL(existing.scope).pathname===workerScope){
   const script=existing.active?.scriptURL||existing.waiting?.scriptURL||existing.installing?.scriptURL;
   if(script&&new URL(script).pathname!==workerPath)throw Error('Another service worker already owns this scope.');
   return existing;
  }
  if(!create)return null;
  return navigator.serviceWorker.register(workerPath,{scope:workerScope,updateViaCache:'none'});
 }
 async function waitActive(r){
  if(r.active)return r;
  const worker=r.installing||r.waiting;
  if(!worker)throw Error('Notification worker is not active.');
  await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Notification worker activation timed out.')),8000);const check=()=>{if(r.active||worker.state==='activated'){clearTimeout(timeout);worker.removeEventListener('statechange',check);resolve();}else if(worker.state==='redundant'){clearTimeout(timeout);worker.removeEventListener('statechange',check);reject(Error('Notification worker unavailable.'));}};worker.addEventListener('statechange',check);check();});
  return r;
 }
 const keyBytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
 async function subscribePush(r,sub){
  await waitActive(r);
  const key=keyBytes(apiState.public_key);
  if(sub){const existing=sub.options.applicationServerKey;if(existing&&Array.from(new Uint8Array(existing)).join(',')!==Array.from(key).join(',')){await sub.unsubscribe();sub=null;}}
  sub??=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  await requestPush('POST',{action:'subscribe',subscription:sub.toJSON()});
 }
 async function verifyPush(force=false){
  if(checking||desktopBusy||!prefs.desktop||permission()!=='granted'||(!admin&&!active)||!pushSupported())return;
  if(!force&&Date.now()-lastCheck<60000)return;
  checking=true;lastCheck=Date.now();
  try{
   apiState=await requestPush();
   reg=await registration(!admin&&apiState.available&&active);
   const sub=await reg?.pushManager.getSubscription();
   let registered=!!(apiState.available&&sub&&(await requestPush('POST',{action:'check',subscription:sub.toJSON()})).registered);
   if(!admin&&active&&permission()==='granted'&&apiState.available&&reg&&!registered){
    await subscribePush(reg,sub);
    registered=true;
   }
   pushActive=!!(registered&&prefs.desktop&&(admin||active)&&permission()==='granted');
  }
  catch{pushActive=false;}finally{checking=false;syncUI();}
 }
 async function requestVisitorDesktop(){
  if(admin||!desktopSupported())return;
  if(permission()==='granted'){verifyPush(true);return;}
  if(permission()!=='default'||visitorPrompted)return;
  visitorPrompted=true;
  try{if(await Notification.requestPermission()==='granted')verifyPush(true);}catch{}
 }
 async function toggleDesktop(retry=false){
  if(desktopBusy||(!admin&&!active))return;
  desktopBusy=true;syncUI();feedback('');
  try{
   if(!retry&&prefs.desktop&&permission()==='granted'){
    // Disable local alerts even if server is unavailable; browser unsubscribe stops push.
    prefs.desktop=false;pushActive=false;save();
    reg=await registration();const sub=await reg?.pushManager.getSubscription();
    if(sub){let removed=false;try{apiState=await requestPush();await requestPush('POST',{action:'unsubscribe',endpoint:sub.endpoint});removed=true;}catch{}
     try{removed=await sub.unsubscribe()||removed;}catch{}
     if(!removed){feedback('Local alerts off. Browser push could not be revoked; block site notifications in browser settings.');return;}
    }
    feedback('Desktop alerts disabled.');return;
   }
   if(!desktopSupported()){feedback('Desktop notifications require a supported secure browser.');return;}
   const granted=permission()==='granted'?'granted':await Notification.requestPermission();
   if(granted!=='granted'){prefs.desktop=false;save();feedback(granted==='denied'?'Allow notifications in browser site settings first.':'Notification permission not granted.');return;}
   prefs.desktop=true;save();pushActive=false;
   try{
    apiState=await requestPush();
    if(pushSupported()){
     reg=await registration(true);
     if(apiState.available){
      await subscribePush(reg,await reg.pushManager.getSubscription());
      pushActive=true;
     }
    }
    feedback(pushActive?'Web Push enabled. Keep the delivery worker running.':'Browser alerts enabled. Web Push runtime is unavailable; open tabs use polling.');
   }catch{feedback('Browser permission granted. Web Push could not be activated; open tabs use polling.');}
  }catch{feedback('Notification preference could not be completed.');}
  finally{desktopBusy=false;syncUI();}
 }
 function setActive(value){const changed=active!==!!value;active=!!value;if(!active&&!admin){pushActive=false;lastCheck=0;}if(active)verifyPush(changed);syncUI();}
 const api={tracker,play,observe,setUnread,setActive,requestVisitorDesktop,background:()=>prefs.background};
 window.PPChatNotification=api;
 if(document.documentElement.dataset.heatmapPreview==='1'||window.top!==window.self)return;
 void preload();
 document.addEventListener('pointerdown',unlock,{passive:true,capture:true});document.addEventListener('keydown',unlock,true);
 document.addEventListener('click',unlock,true);
 if(admin)document.addEventListener('change',e=>{const key=e.target.dataset?.pnPref;if(!Object.hasOwn(defaults,key)||key==='desktop')return;prefs[key]=e.target.checked;save();window.dispatchEvent(new Event('pp-chat-notification-change'));});
 if(admin)document.addEventListener('click',e=>{
  if(e.target.closest?.('[data-pn-audio]')){unlock();return;}
  if(e.target.closest?.('[data-pn-toast-dismiss]')){const node=document.querySelector('[data-pn-inbox-toast]');if(node)node.hidden=true;return;}
  if(e.target.closest?.('[data-pn-desktop]')){void toggleDesktop();return;}
  if(e.target.closest?.('[data-pn-retry]')){void toggleDesktop(true);return;}
  if(e.target.closest?.('[data-pn-test]')){unlock();if(loading)loading.then(play);else play();if(prefs.desktop&&permission()==='granted')browserAlert('test',true);feedback('Test requested. Sound and desktop alerts depend on browser permission.');return;}
 });
 // Settings is replaced via AJAX; synchronize only when a new preferences panel is inserted.
 if(admin&&typeof MutationObserver==='function')new MutationObserver(records=>{if(records.some(r=>Array.from(r.addedNodes).some(n=>n.nodeType===1&&(n.matches?.('[data-pn-settings]')||n.querySelector?.('[data-pn-settings]')))))syncUI();}).observe(document.body,{childList:true,subtree:true});
 if(admin)window.addEventListener('storage',e=>{if(e.key===storageKey){prefs=stored();if(!prefs.sound)pendingSound=null;if(!prefs.desktop)pushActive=false;syncUI();window.dispatchEvent(new Event('pp-chat-notification-change'));}});
 if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{
  if(e.data?.type==='pp-chat-push'&&e.data.scope===scope&&prefs.desktop){observe(e.data.id,'push');window.dispatchEvent(new Event('pp-chat-push-refresh'));}
  if(!admin&&e.data?.type==='pp-chat-open')openChat();
 });
 if(admin&&document.querySelector('[data-pn-console]')){
  const boot=document.querySelector('[data-pn-console]');active=true;
  observe(boot.dataset.pnLatest);setUnread(Number(boot.dataset.pnUnread));let timer=0,request=null,epoch=0;
  function schedule(){clearTimeout(timer);if(!stopped&&(!document.hidden||prefs.background))timer=setTimeout(poll,document.hidden?10000:4000);}
  async function poll(){
   if(stopped||(document.hidden&&!prefs.background))return;clearTimeout(timer);const ticket=++epoch;request?.abort();request=new AbortController();
   try{const r=await fetch('/partner-console/chat-api.php?mode=notification',{credentials:'same-origin',cache:'no-store',signal:request.signal});if(ticket!==epoch)return;if(r.status===401||r.status===403){stopped=true;pushActive=false;pendingSound=null;setUnread(0);return;}if(r.ok){const data=await r.json();if(ticket===epoch){observe(data.latest_incoming);setUnread(data.unread);if(!document.hidden)verifyPush();}}}catch{}finally{if(ticket===epoch)schedule();}
  }
  function reconcile(){clearTimeout(timer);++epoch;request?.abort();poll();}
  // Navigating away also hides the document. Use the background interval
  // instead of starting a request from a document that may be unloading.
  function visibilityChanged(){if(document.hidden)schedule();else reconcile();}
  document.addEventListener('visibilitychange',visibilityChanged);window.addEventListener('pp-chat-notification-change',reconcile);window.addEventListener('pp-chat-push-refresh',reconcile);poll();verifyPush(true);
 }
 syncUI();
})();
