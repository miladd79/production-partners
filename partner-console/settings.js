// Sidebar theme persists server-side without discarding the current page or form draft.
(()=>{
  const form=document.querySelector('[data-pp-theme]');if(!form||!window.fetch||!window.AbortController)return;
  const feedback=document.querySelector('[data-pp-theme-feedback]'),buttons=[...form.querySelectorAll('button[name=theme]')];
  let busy=false;
  form.addEventListener('submit',async e=>{
    const theme=e.submitter?.value;if(theme!=='light'&&theme!=='dark')return;
    e.preventDefault();if(busy||document.documentElement.dataset.theme===theme)return;
    busy=true;buttons.forEach(b=>b.disabled=true);feedback.textContent='Saving theme…';
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    try{
      const data=new URLSearchParams(new FormData(form));data.set('theme',theme);
      const r=await fetch(form.getAttribute('action')||location.href,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},body:data,signal:controller.signal});
      if(!r.ok||!r.headers.get('Content-Type')?.includes('application/json'))throw Error('Theme not confirmed');
      const result=await r.json();if(result.ok!==true||result.theme!==theme)throw Error('Theme not confirmed');
      document.documentElement.dataset.theme=theme;
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.value===theme)));
      feedback.textContent='Theme saved.';
    }catch{feedback.textContent='Theme could not be confirmed. Reload to check or retry.';}
    finally{clearTimeout(timer);busy=false;buttons.forEach(b=>b.disabled=false);}
  });
})();


// Telegram diagnostics use delegated handlers so they survive workspace navigation.
(()=>{
 const pending=new WeakSet(),results=new WeakMap();
 const find=(root,sel)=>root.querySelector(sel);
 const text=(root,sel,value)=>{const node=find(root,sel);if(node)node.textContent=value;};
 function rows(root){return Array.from(root.querySelectorAll('[data-tg-admin]'));}
 function dirty(root){return !!find(root,'[name=bot_token]').value.trim()||rows(root).some(row=>find(row,'input').value.trim()!==row.dataset.savedId);}
 function refreshRows(root){
  const tokenChanged=!!find(root,'[name=bot_token]').value.trim();
  for(const row of rows(root)){
   const value=find(row,'input').value.trim(),saved=row.dataset.savedId;
   const original=results.get(row);
   const same=!tokenChanged&&value===saved;
   row.dataset.delivery=value&&same?(original?.state||'neutral'):'neutral';
   text(row,'[data-tg-admin-result]',!value?'':!same?'Save changes to test':original?.label||'Not tested');
  }
 }
 function init(root){for(const row of rows(root))if(!results.has(row))results.set(row,{state:row.dataset.delivery,label:find(row,'[data-tg-admin-result]').textContent});}
 document.addEventListener('input',e=>{
  const root=e.target.closest?.('[data-tg-settings]');if(!root||!e.target.matches('[name="admin_ids[]"],[name=bot_token]'))return;
  init(root);refreshRows(root);
 });
 document.addEventListener('submit',async e=>{
  const form=e.target;if(!form.matches?.('[data-tg-test]'))return;
  const root=form.closest('[data-tg-settings]');if(!root||!window.fetch)return;
  e.preventDefault();if(pending.has(root))return;
  init(root);
  if(dirty(root)){text(root,'[data-tg-feedback]','Save the changed token or administrator IDs before testing.');return;}
  const button=find(form,'[type=submit]');const body=new URLSearchParams(new FormData(form));
  const previous=new Map(rows(root).map(row=>[row,results.get(row)]));
  pending.add(root);button.disabled=true;root.setAttribute('aria-busy','true');form.dataset.testing='true';
  text(root,'[data-tg-test-label]','Testing connection…');text(root,'[data-tg-feedback]','Checking bot and saved administrators…');
  for(const row of rows(root))if(row.dataset.savedId){results.set(row,{state:'neutral',label:'Checking…'});}
  refreshRows(root);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),65000);
  try{
   const response=await fetch('/partner-console/telegram-test-api.php',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},body,signal:controller.signal});
   if(!response.headers.get('Content-Type')?.includes('application/json'))throw Error('Connection test could not be confirmed.');
   const data=await response.json();if(!response.ok||data.ok!==true){const error=Error(data.error||'Connection test failed.');error.rejected=response.status===409||response.status===401||response.status===403;throw error;}
   if(!root.isConnected)return;
   const state=data.settings;
   if(String(state.revision)!==body.get('revision'))throw Error('Settings changed. Reload the settings tab.');
   const byId=new Map(state.admin_results.map(r=>[r.id,r]));
   const verified=state.check_state==='ok';
   for(const row of rows(root))results.set(row,byId.get(row.dataset.savedId)||{state:'neutral',label:'Not tested'});
   refreshRows(root);
   find(root,'[data-tg-bot-state]').dataset.state=verified?'verified':'configured';
   text(root,'[data-tg-bot-label]',verified?'Verified':'Token saved');
   text(root,'[data-tg-bot-name]',verified?'@'+state.bot_username:'Not verified');
   text(root,'[data-tg-bot-id]',verified?'ID '+state.bot_id:'Test the saved token');
   text(root,'[data-tg-transport]',verified?(Number(state.webhook_present)?'Webhook registered':'No webhook'):'Not checked');
   text(root,'[data-tg-pending]',verified?state.pending_updates+' pending updates':'Diagnostics unavailable');
   find(root,'[data-tg-webhook-warning]').hidden=!(verified&&Number(state.webhook_present));
   text(root,'[data-tg-last-result]',data.state_label);
   find(root,'[data-tg-last-result]').classList.toggle('pp-settings-good',verified);
   text(root,'[data-tg-last-checked]',data.checked_label);
   const connected=state.admin_results.filter(r=>r.state==='connected').length;
   text(root,'[data-tg-admin-count]',connected+' of '+state.ids.length+' reachable');
   Array.from(root.querySelectorAll('.pp-tg-slots i')).forEach((slot,i)=>slot.dataset.delivery=byId.get(state.ids[i])?.state||'neutral');
   text(root,'[data-tg-feedback]',data.message+' '+connected+' of '+state.ids.length+' administrators reachable.'+(dirty(root)?' Unsaved changes are not tested.':''));
  }catch(error){
   if(root.isConnected){for(const row of rows(root))results.set(row,error.rejected?previous.get(row):{state:row.dataset.savedId?'unknown':'neutral',label:row.dataset.savedId?'Test not confirmed':''});refreshRows(root);text(root,'[data-tg-feedback]',error.name==='AbortError'?'Test timed out. Check again later.':error.message||'Test unavailable.');}
  }finally{
   clearTimeout(timer);pending.delete(root);button.disabled=false;root.removeAttribute('aria-busy');delete form.dataset.testing;text(root,'[data-tg-test-label]','Test saved connection');
  }
 });
})();
