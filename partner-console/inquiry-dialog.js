// Native top layer; only authenticated, on-demand detail fragments are loaded.
window.PPConsoleInquiry=function(root=document){
  const dialog=root.querySelector('#crm-inquiry-dialog');if(!dialog?.showModal)return;
  const body=dialog.querySelector('[data-crm-body]'),title=dialog.querySelector('#crm-dialog-title');
  let opener=null,detailURL=null,controller=null,busy=false,dirty=false,refreshing=false,outside=false,activeTab='overview';
  let disposed=false;const refreshController=new AbortController();
  const announcement=dialog.querySelector('[data-crm-announcement]');
  const error=message=>{const p=document.createElement('p');p.className='notice';p.setAttribute('role','alert');p.textContent=message;return p;};
  async function load(url,options={},signal){
    const timeout=new AbortController(),abort=()=>timeout.abort();
    signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
    const timer=setTimeout(abort,15000);
    try{
    const r=await fetch(url,{credentials:'same-origin',cache:'no-store',...options,signal:timeout.signal});
    if(r.status===401||r.status===403)throw Error('Session expired or request rejected. Reload the console.');
    if(!r.ok)throw Error('Unable to load inquiry. Please retry.');
    const d=new DOMParser().parseFromString(await r.text(),'text/html');
    const record=d.querySelector('#crm-detail-content');
    if(!record)throw Error('Sign in again or reload the console.');
    return document.importNode(record,true);
    }catch(e){if(e.name==='AbortError'&&!signal?.aborted)throw Error('Request timed out.');throw e;}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  }
  function selectTab(key,focus=false){
    const tabs=[...body.querySelectorAll('[data-crm-tab]')],panels=[...body.querySelectorAll('[data-crm-panel]')];
    if(!tabs.some(t=>t.dataset.crmTab===key))return;
    activeTab=key;
    for(const tab of tabs){const selected=tab.dataset.crmTab===key;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;if(selected&&focus)tab.focus({preventScroll:true});}
    for(const panel of panels)panel.hidden=panel.dataset.crmPanel!==key;
  }
  function renderDetail(record,key='overview',draft=''){
    body.replaceChildren(record);
    const nav=body.querySelector('[data-crm-tabs]');
    if(nav){
      nav.hidden=false;nav.setAttribute('role','tablist');
      for(const tab of nav.querySelectorAll('[data-crm-tab]')){const k=tab.dataset.crmTab;tab.id='crm-record-tab-'+k;tab.setAttribute('role','tab');tab.setAttribute('aria-controls','crm-record-panel-'+k);}
      for(const panel of body.querySelectorAll('[data-crm-panel]')){const k=panel.dataset.crmPanel;panel.id='crm-record-panel-'+k;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby','crm-record-tab-'+k);panel.tabIndex=0;}
      selectTab(key);
    }
    const note=body.querySelector('textarea[name=note]');if(note&&draft)note.value=draft;
  }
  body.addEventListener('click',e=>{const tab=e.target.closest?.('[data-crm-tab]');if(tab)selectTab(tab.dataset.crmTab,true);});
  body.addEventListener('keydown',e=>{
    const tab=e.target.closest?.('[data-crm-tab]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    const tabs=[...body.querySelectorAll('[data-crm-tab]')];const index=tabs.indexOf(tab);
    const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
    e.preventDefault();selectTab(tabs[next].dataset.crmTab,true);
  });
  async function open(link){
    if(disposed||dialog.open||refreshing)return;
    opener=link;detailURL=new URL(link.href,location.href);detailURL.searchParams.set('fragment','inquiry');
    activeTab='overview';announcement.textContent='Loading inquiry…';body.textContent='Loading inquiry…';dialog.showModal();dialog.scrollTop=0;title.focus({preventScroll:true});
    controller=new AbortController();const current=controller;
    try{const detail=await load(detailURL,{},current.signal);if(dialog.open&&controller===current){renderDetail(detail);announcement.textContent='Inquiry details loaded.';}}
    catch(e){if(dialog.open&&controller===current&&e.name!=='AbortError')body.replaceChildren(error(e.message));}
  }
  async function refresh(){
    const url=location.href;
    const r=await fetch(url,{credentials:'same-origin',cache:'no-store',headers:{'X-PP-Workspace':'1',Accept:'application/json'},signal:AbortSignal.any([AbortSignal.timeout(15000),refreshController.signal])});
    if(!r.ok)throw Error();
    const data=await r.json();
    if(data.version!==1||data.page!=='inquiries'||typeof data.html!=='string'||!Number.isSafeInteger(data.newCount)||data.newCount<0)throw Error();
    const d=new DOMParser().parseFromString(data.html,'text/html');
    if(!d.querySelector('.crm-inbox')||!d.querySelector('.crm-metrics'))throw Error();
    if(disposed||!dialog.isConnected||location.href!==url)return;
    for(const selector of ['.crm-inbox','.crm-metrics']){
      const old=root.querySelector(selector),next=d.querySelector(selector);
      if(old&&next)old.replaceWith(document.importNode(next,true));
    }
    const link=document.querySelector('.live-side a[href="?page=inquiries"]');
    if(link){let badge=link.querySelector('.crm-count');if(data.newCount){if(!badge){badge=document.createElement('span');badge.className='crm-count';link.append(badge);}badge.textContent=String(data.newCount);}else badge?.remove();}
  }
  function close(){if(!busy&&dialog.open)dialog.close();}
  root.addEventListener('click',e=>{
    const link=e.target.closest?.('[data-crm-open]');
    if(!link||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();void open(link);
  });
  dialog.querySelector('[data-crm-close]').addEventListener('click',close);
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  dialog.addEventListener('pointerdown',e=>{outside=e.target===dialog;});
  dialog.addEventListener('click',e=>{if(outside&&e.target===dialog)close();outside=false;});
  dialog.addEventListener('close',async()=>{
    controller?.abort();controller=null;outside=false;
    const href=opener?.getAttribute('href');
    if(disposed)return;
    if(dirty){dirty=false;refreshing=true;try{await refresh();}catch{if(!disposed)root.querySelector('.crm-inbox')?.prepend(error('Changes may be saved. Reload the inbox for current data.'));}finally{refreshing=false;}}
    if(disposed)return;
    const next=[...document.querySelectorAll('[data-crm-open]')].find(a=>a.getAttribute('href')===href);
    (next||document.querySelector('.crm-filters input[name=q]'))?.focus({preventScroll:true});
    body.replaceChildren();announcement.textContent='';activeTab='overview';opener=null;detailURL=null;
  });
  dialog.addEventListener('submit',async e=>{
    if(!(e.target instanceof HTMLFormElement))return;
    e.preventDefault();if(busy||!detailURL)return;
    const form=e.target;
    const data=new URLSearchParams(new FormData(form));
    const tab=activeTab,action=form.dataset.crmAction,draft=body.querySelector('textarea[name=note]')?.value||'';
    announcement.textContent='Saving changes…';
    busy=true;dialog.setAttribute('aria-busy','true');dirty=true;
    const buttons=[...dialog.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
    try{const record=await load(detailURL,{method:'POST',body:data});const message=record.querySelector('[role=status]')?.textContent?.trim()||'';renderDetail(record,action==='note'?'activity':tab,action==='note'&&message==='Internal note saved.'?'':draft);announcement.textContent=message||'Inquiry updated.';const notice=body.querySelector('[role=status]');if(notice){notice.tabIndex=-1;notice.focus({preventScroll:true});}else body.querySelector('[data-crm-action="'+(action==='note'?'note':'status')+'"] button')?.focus({preventScroll:true});}
    catch(e){announcement.textContent='Unable to confirm changes.';form.prepend(error(e.message+' Your input is retained; check the record before retrying.'));}
    finally{busy=false;dialog.removeAttribute('aria-busy');buttons.forEach(b=>b.disabled=false);}
  });
  return ()=>{disposed=true;controller?.abort();refreshController.abort();if(dialog.open)dialog.close();};
};
