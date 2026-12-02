/* First-party progressive navigation. No private HTML or response cache. */
(()=>{
 let root=document.getElementById('pp-workspace');
 const shell=document.querySelector('.live-shell'),status=document.getElementById('pp-workspace-status');
 if(!root||!shell||!status||!window.fetch||!window.AbortController||!history.pushState)return;
 const message=status.querySelector('[data-pp-workspace-message]'),retry=status.querySelector('[data-pp-workspace-retry]');
 const pages=new Set(['overview','inquiries','chat','chat-contacts','heatmaps','sessions','funnel','settings']);
 const safeWrites=new Set(['profile','profile_confirm','profile_cancel','revoke','inquiry_status','inquiry_note']);
 const modules={chat:['PPConsoleChat','chat.js'],'chat-contacts':['PPConsoleChatContacts','chat-contacts.js'],inquiries:['PPConsoleInquiry','inquiry-dialog.js'],sessions:['PPConsoleSession','session-dialog.js'],heatmaps:['PPConsoleHeatmap','heatmap-live.js']};
 const loaded=new Map();
 let dispose=null,epoch=0,request=null,writing=false,queuedPop=null,debounce=null,lastRetry=null,committed=new URL(location.href),scrollFrame=0;
 const isFilter=form=>form.matches('.hm-filter,.pa-filter,.crm-filters,.fn-filter');
 function localURL(value){
  try{const u=new URL(value,location.href);return u.origin===location.origin&&['/partner-console/','/partner-console/index.php'].includes(u.pathname)&&!u.searchParams.has('fragment')?u:null;}catch{return null;}
 }
 function setStatus(kind,text='',again=null){
  lastRetry=again;status.hidden=!kind;status.dataset.kind=kind||'';message.textContent=text;retry.hidden=!again;retry.textContent='Retry';
 }
 function rememberScroll(){
  if(location.href===committed.href)history.replaceState({ppWorkspace:true,y:scrollY},'',committed.href);
 }
 history.scrollRestoration='manual';rememberScroll();
 addEventListener('scroll',()=>{if(scrollFrame)return;scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;rememberScroll();});},{passive:true});
 function getModule(page,visual){
  const spec=modules[page];if(!spec||(page==='heatmaps'&&!visual))return Promise.resolve(null);
  const [name,file]=spec;if(typeof window[name]==='function')return Promise.resolve(window[name]);
  if(!loaded.has(name)){
   loaded.set(name,new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='/partner-console/'+file+(page==='chat'||page==='chat-contacts'?'?v=14.3.6.1':'?v=13.5.7');script.async=true;
    const timer=setTimeout(()=>{script.remove();reject(Error('Workspace controls timed out.'));},12000);
    script.onload=()=>{clearTimeout(timer);typeof window[name]==='function'?resolve(window[name]):reject(Error('Workspace controls unavailable.'));};
    script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('Workspace controls unavailable.'));};document.head.append(script);
   }).catch(e=>{loaded.delete(name);throw e;}));
  }
  return loaded.get(name);
 }
 function startController(init,node){try{return init?.(node)||null;}catch{return null;}}
 const initialRoot=root,initialSpec=modules[root.dataset.page];
 if(initialSpec&&typeof window[initialSpec[0]]==='function')dispose=startController(window[initialSpec[0]],root);
 else getModule(root.dataset.page,root.dataset.visual==='1').then(init=>{if(root===initialRoot&&!dispose)dispose=startController(init,root);}).catch(()=>{if(root===initialRoot)setStatus('error','Some controls could not be loaded. Reload to retry.');});
 function cancelPending(){clearTimeout(debounce);debounce=null;if(request&&!writing){epoch++;request.abort();request=null;root.removeAttribute('aria-busy');setStatus(null);}}
 function focusKey(node){
  if(!node||!root.contains(node))return null;
  const form=node.closest?.('form');return form&&isFilter(form)&&node.name?{name:node.name,start:node.selectionStart,end:node.selectionEnd}:null;
 }
 function restoreFocus(key,wasInside){
  if(key){const form=root.querySelector('.hm-filter,.pa-filter,.crm-filters,.fn-filter');const field=form&&Array.from(form.elements).find(x=>x.name===key.name&&x.type!=='hidden');if(field){field.focus({preventScroll:true});if(typeof key.start==='number'&&field.setSelectionRange)try{field.setSelectionRange(key.start,key.end);}catch{}return;}}
  if(wasInside){const h=root.querySelector('h1');if(h){h.tabIndex=-1;h.focus({preventScroll:true});}}
 }
 function updateShell(data){
  for(const link of shell.querySelectorAll('.live-side a.live-nav')){
   const selected=new URL(link.href).searchParams.get('page')===data.page;link.classList.toggle('active',selected);
   if(selected)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
   if(new URL(link.href).searchParams.get('page')==='inquiries'){
    let badge=link.querySelector('.crm-count');if(data.newCount>0){if(!badge){badge=document.createElement('span');badge.className='crm-count';link.append(badge);}badge.textContent=String(data.newCount);}else badge?.remove();
   }
   if(new URL(link.href).searchParams.get('page')==='chat'&&Number.isSafeInteger(data.chatUnread)){
    let badge=link.querySelector('[data-chat-unread]');if(data.chatUnread>0){if(!badge){badge=document.createElement('span');badge.className='crm-count';badge.setAttribute('data-chat-unread','');link.append(badge);}badge.textContent=String(data.chatUnread);}else badge?.remove();
   }
  }
  const crumb=shell.querySelector('.breadcrumb b'),account=shell.querySelector('.topbar .account'),mobileAccount=shell.querySelector('[data-pp-mobile-account]'),theme=shell.querySelector('[data-pp-theme]');
  const mobileChat=shell.querySelector('[data-pp-mobile-chat]');if(mobileChat){if(data.page==='chat')mobileChat.setAttribute('aria-current','page');else mobileChat.removeAttribute('aria-current');}
  if(Number.isSafeInteger(data.chatUnread)&&data.chatUnread>=0)window.PPChatNotification?.setUnread(data.chatUnread);
  if(mobileAccount)mobileAccount.textContent=data.account;
  if(crumb)crumb.textContent=data.title;if(account)account.textContent=data.account;
  const returnURL=localURL('/partner-console/'+data.themeReturn);if(theme&&returnURL)theme.setAttribute('action',returnURL.href);
 }
 function validResponse(data){return data&&data.version===1&&pages.has(data.page)&&typeof data.html==='string'&&typeof data.title==='string'&&typeof data.account==='string'&&typeof data.themeReturn==='string'&&typeof data.visual==='boolean'&&Number.isSafeInteger(data.newCount)&&data.newCount>=0;}
 function writeHistory(url,kind,y){
  if(kind==='pop')history.replaceState({ppWorkspace:true,y},'',url.href);
  else if(kind==='replace'||url.href===committed.href)history.replaceState({ppWorkspace:true,y},'',url.href);
  else history.pushState({ppWorkspace:true,y},'',url.href);
  committed=new URL(url.href);
 }
 async function navigate(target,{kind='push',body=null,focus=null,y=null}={}){
  const url=localURL(target);if(!url)return;
  const mutation=body!==null;
  if(writing){if(kind==='pop')queuedPop={url,y};return;}
  cancelPending();rememberScroll();
  const stamp=++epoch,controller=new AbortController();request=controller;writing=mutation;
  const oldPage=root.dataset.page,wasInside=root.contains(document.activeElement),oldY=scrollY;
  root.setAttribute('aria-busy','true');setStatus('loading',mutation?'Saving changes…':'Loading workspace…');
  const timer=setTimeout(()=>controller.abort(),20000);
  try{
   const response=await fetch(url.href,{method:mutation?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:{'X-PP-Workspace':'1',Accept:'application/json'},...(mutation?{body}:{}),signal:controller.signal});
   if(stamp!==epoch)return;
   if(response.status===401||response.status===403){location.assign(mutation?committed.href:url.href);return;}
   if(!response.ok||!response.headers.get('Content-Type')?.includes('application/json'))throw Error('Workspace request failed.');
   const data=await response.json();if(!validResponse(data))throw Error('Workspace response could not be verified.');
   const destination=localURL(response.url||url.href);if(!destination)throw Error('Invalid destination.');
   if(!mutation)destination.hash=url.hash;
   let moduleFailed=false;
   const init=await getModule(data.page,data.visual).catch(()=>{moduleFailed=true;return null;});
   if(stamp!==epoch||controller.signal.aborted)throw Error('Request superseded.');
   const next=document.createElement('div');next.id='pp-workspace';next.className=root.className;next.dataset.page=data.page;next.dataset.visual=data.visual?'1':'0';next.innerHTML=data.html;
   dispose?.();dispose=null;root.replaceWith(next);root=next;updateShell(data);
   const nextY=y??(oldPage===data.page?oldY:0);
   // A response to a write is never replayed as POST by browser history.
   if(!queuedPop)writeHistory(destination,mutation?'replace':kind,nextY);
   dispose=startController(init,root);
   if(!queuedPop){if(destination.hash){const anchor=document.getElementById(destination.hash.slice(1));if(anchor)anchor.scrollIntoView();else scrollTo(0,nextY);}else scrollTo(0,nextY);restoreFocus(focus,wasInside);rememberScroll();}
   if(moduleFailed)setStatus('error','View loaded, but some controls are unavailable.',()=>navigate(destination,{kind:'replace'}));else setStatus(null);
  }catch(e){
   if(stamp!==epoch)return;
   if(kind==='pop')history.replaceState({ppWorkspace:true,y:oldY},'',committed.href);
   setStatus('error',mutation?'Save could not be confirmed. Your input is retained. Refresh the record before retrying.':'Unable to load this view. The current page is still available.',mutation?()=>navigate(committed,{kind:'replace'}):()=>navigate(url,{kind,focus,y}));
   if(mutation)retry.textContent='Refresh';else retry.textContent='Retry';
  }finally{
   clearTimeout(timer);
   if(stamp===epoch){request=null;writing=false;root.removeAttribute('aria-busy');if(queuedPop){const pending=queuedPop;queuedPop=null;void navigate(pending.url,{kind:'pop',y:pending.y});}}
  }
 }
 retry.addEventListener('click',()=>lastRetry?.());
 document.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  const link=e.target.closest?.('a[href]');if(!link||!shell.contains(link)||link.hasAttribute('download')||(link.target&&link.target!=='_self'))return;
  const url=localURL(link.href);if(!url)return;
  if(url.pathname===location.pathname&&url.search===location.search&&url.hash)return;
  e.preventDefault();if(writing||root.querySelector('dialog[open]'))return;
  void navigate(url);
 });
 function formURL(form,submitter){
  const url=localURL(form.getAttribute('action')||location.href);if(!url)return null;
  const data=new FormData(form);if(submitter?.name)data.append(submitter.name,submitter.value);
  url.search=new URLSearchParams(data).toString();url.hash='';return url;
 }
 document.addEventListener('submit',e=>{
  const form=e.target;if(e.defaultPrevented||!(form instanceof HTMLFormElement)||!root.contains(form)||form.closest('dialog')||(form.getAttribute('target')&&form.getAttribute('target')!=='_self'))return;
  if((form.getAttribute('method')||'get').toLowerCase()==='get'){
   const url=formURL(form,e.submitter);if(!url)return;e.preventDefault();if(!writing)void navigate(url,{focus:focusKey(document.activeElement)});return;
  }
  if((form.getAttribute('method')||'get').toLowerCase()!=='post')return;
  const data=new URLSearchParams(new FormData(form));if(e.submitter?.name)data.append(e.submitter.name,e.submitter.value);
  const url=localURL(form.getAttribute('action')||location.href);if(!url||!safeWrites.has(data.get('action')))return;
  e.preventDefault();if(!writing)void navigate(url,{body:data});
 });
 // Filter events use delegation because the workspace node is replaced.
 document.addEventListener('change',e=>{
  const field=e.target,form=field.form;if(writing||!root.contains(field)||!form||!isFilter(form)||field.tagName!=='SELECT')return;
  const url=formURL(form);if(url)void navigate(url,{focus:focusKey(field)});
 });
 function scheduleSearch(e){
  const field=e.target,form=field.form;if(writing||e.isComposing||!root.contains(field)||!form||!isFilter(form)||field.name!=='q')return;
  cancelPending();debounce=setTimeout(()=>{debounce=null;if(!root.contains(field))return;const url=formURL(form);if(url)void navigate(url,{focus:focusKey(field)});},350);
 }
 document.addEventListener('input',scheduleSearch);document.addEventListener('compositionend',scheduleSearch);
 addEventListener('popstate',e=>{const url=localURL(location.href);if(!url){location.reload();return;}void navigate(url,{kind:'pop',y:e.state?.y??0});});
 addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
})();
