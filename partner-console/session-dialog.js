// Read-only session record, fetched only when requested.
window.PPConsoleSession=function(root=document){
 const dialog=root.querySelector('#pa-session-dialog');
 if(!dialog?.showModal||!window.fetch||!window.AbortController)return;
 const body=dialog.querySelector('[data-pa-body]'),title=dialog.querySelector('#pa-dialog-title'),announcement=dialog.querySelector('[data-pa-announcement]');
 let opener=null,request=null,outside=false,epoch=0;
 function selectTab(key,focus=false){
  const tabs=[...body.querySelectorAll('[data-pa-tab]')];if(!tabs.some(t=>t.dataset.paTab===key))return;
  for(const t of tabs){const selected=t.dataset.paTab===key;t.setAttribute('aria-selected',String(selected));t.tabIndex=selected?0:-1;if(selected&&focus)t.focus({preventScroll:true});}
  for(const panel of body.querySelectorAll('[data-pa-panel]'))panel.hidden=panel.dataset.paPanel!==key;
 }
 function enhance(record){
  body.replaceChildren(record);
  const nav=body.querySelector('[data-pa-tabs]');if(!nav)return;
  nav.hidden=false;nav.setAttribute('role','tablist');
  for(const t of nav.querySelectorAll('[data-pa-tab]')){const key=t.dataset.paTab;t.id='pa-record-tab-'+key;t.setAttribute('role','tab');t.setAttribute('aria-controls','pa-record-panel-'+key);}
  for(const p of body.querySelectorAll('[data-pa-panel]')){const key=p.dataset.paPanel;p.id='pa-record-panel-'+key;p.setAttribute('role','tabpanel');p.setAttribute('aria-labelledby','pa-record-tab-'+key);p.tabIndex=0;}
  selectTab('overview');
 }
 function message(text,retry=false){
  const p=document.createElement('p');p.className='pa-empty';p.textContent=text;body.replaceChildren(p);
  if(retry){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Retry';b.addEventListener('click',()=>{if(opener&&dialog.open)void load(opener);});body.append(b);}
  announcement.textContent=text;
 }
 async function load(link){
  request?.abort();const current=new AbortController(),stamp=++epoch;request=current;
  const timer=setTimeout(()=>current.abort(),15000);
  const url=new URL(link.href,location.href);url.hash='';url.searchParams.set('fragment','session');
  body.setAttribute('aria-busy','true');message('Loading session record…');
  try{
   const r=await fetch(url,{credentials:'same-origin',cache:'no-store',signal:current.signal});
   if(r.status===401||r.status===403)throw Error('Your admin session expired. Reload the console and sign in.');
   if(r.status===404)throw Error('This session is unavailable or was withdrawn.');
   if(!r.ok)throw Error('Unable to load the session. Please retry.');
   const record=new DOMParser().parseFromString(await r.text(),'text/html').querySelector('#pa-record-content');
   if(!record)throw Error('Session record could not be verified. Reload the console.');
   if(dialog.open&&stamp===epoch){enhance(document.importNode(record,true));announcement.textContent='Session record loaded.';}
  }catch(e){if(dialog.open&&stamp===epoch)message(e.name==='AbortError'?'Request timed out. Please retry.':e.message,true);}
  finally{clearTimeout(timer);if(stamp===epoch){request=null;body.removeAttribute('aria-busy');}}
 }
 root.addEventListener('click',e=>{
  const link=e.target.closest?.('[data-pa-open]');if(!link||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||dialog.open)return;
  try{dialog.showModal();}catch{return;}e.preventDefault();opener=link;dialog.scrollTop=0;title.focus({preventScroll:true});void load(link);
 });
 body.addEventListener('click',e=>{const t=e.target.closest?.('[data-pa-tab]');if(t)selectTab(t.dataset.paTab,true);});
 body.addEventListener('keydown',e=>{
  const t=e.target.closest?.('[data-pa-tab]');if(!t||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  const tabs=[...body.querySelectorAll('[data-pa-tab]')],i=tabs.indexOf(t),n=tabs.length;
  const next=e.key==='Home'?0:e.key==='End'?n-1:(i+(e.key==='ArrowRight'?1:-1)+n)%n;e.preventDefault();selectTab(tabs[next].dataset.paTab,true);
 });
 dialog.querySelector('[data-pa-close]').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('pointerdown',e=>{outside=e.target===dialog;});
 dialog.addEventListener('click',e=>{if(outside&&e.target===dialog)dialog.close();outside=false;});
 dialog.addEventListener('close',()=>{
  if(dialog.open)return;
  epoch++;request?.abort();request=null;outside=false;body.replaceChildren();body.removeAttribute('aria-busy');announcement.textContent='';
  opener?.focus({preventScroll:true});opener=null;
 });
 return ()=>{epoch++;request?.abort();request=null;if(dialog.open)dialog.close();};
};
