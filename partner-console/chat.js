(()=>{
 window.PPConsoleChat=function(root){
  const el=root.querySelector('[data-live-chat]');if(!el)return null;
  const q=s=>el.querySelector(s),list=q('[data-lc-list]'),messages=q('[data-lc-messages]'),form=q('[data-lc-compose]'),feedback=q('[data-lc-feedback]'),search=q('[data-lc-search]'),filters=Array.from(el.querySelectorAll('[data-lc-filter]'));
  let selected=null,filter='all',rows=[],timer=0,req=null,epoch=0,disposed=false,busy=false,sig='',listSig='',pending=null,ackInFlight=false,seen=new Set(),drafts=new Map(),receiptFrame=0;
  const media=window.PPChatMedia,composer=media.composer(form);
  const endpoint='/partner-console/chat-api.php';
  const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  function renderList(){
   const term=search.value.trim().toLowerCase();
   const visible=rows.filter(r=>(filter==='all'||r.status===filter)&&(!term||r.name.toLowerCase().includes(term)||(r.last_message||'').toLowerCase().includes(term)));
   const key=JSON.stringify([selected,visible]);if(key===listSig)return;listSig=key;
   const active=document.activeElement?.dataset?.reference;
   list.replaceChildren();
   for(const r of visible){
    const b=node('button','lc-row');b.type='button';b.dataset.reference=r.public_id;b.setAttribute('aria-pressed',String(r.public_id===selected));
    const a=node('span','lc-avatar',r.name.trim().slice(0,1).toUpperCase()||'?'),body=node('span');body.append(node('strong','',r.name),node('small','',r.last_message||'Contact details received'));
    b.append(a,body);if(Number(r.unread_admin)>0)b.append(node('b','',String(r.unread_admin)));list.append(b);
    if(active===r.public_id)b.focus({preventScroll:true});
   }
   if(!visible.length)list.append(node('p','muted','No conversations found.'));
  }
  function receipts(){
   if(disposed||busy||ackInFlight||!selected||document.hidden||!document.hasFocus()||q('[data-lc-thread]').hidden||q('[data-lc-profile-dialog]').open)return;
   const rect=messages.getBoundingClientRect();
   const ids=Array.from(messages.querySelectorAll('[data-incoming-unread]')).filter(n=>{const r=n.getBoundingClientRect();return r.height>0&&r.bottom>rect.top&&r.top<rect.bottom&&!seen.has(n.dataset.messageId);}).slice(0,100).map(n=>n.dataset.messageId);
   if(!ids.length)return;
   const ref=selected;ackInFlight=true;api({action:'read',reference:ref,ids}).then(()=>{if(selected===ref)ids.forEach(id=>seen.add(id));}).catch(()=>{}).finally(()=>{ackInFlight=false;});
  }
  function queueReceipts(){cancelAnimationFrame(receiptFrame);receiptFrame=requestAnimationFrame(receipts);}
  function sidebarUnread(total){
   if(window.PPChatNotification){window.PPChatNotification.setUnread(Number(total));return;}
   const link=document.querySelector('.live-side a[href="?page=chat"]');if(!link)return;
   let b=link.querySelector('[data-chat-unread]');
   if(total>0){if(!b){b=node('span','crm-count');b.setAttribute('data-chat-unread','');link.append(b);}b.textContent=String(total);}else b?.remove();
  }
  function presenceLabel(p){
   if(p?.online)return 'Online';
   if(!p?.last_seen_at)return 'Last seen unavailable';
   const date=new Date(p.last_seen_at);if(!Number.isFinite(date.getTime()))return 'Last seen unavailable';
   const zone='America/Toronto',day=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'short',day:'numeric'});
   const clock=new Intl.DateTimeFormat('en-CA',{timeZone:zone,hour:'numeric',minute:'2-digit'});
   const today=day.format(date)===day.format(new Date());
   return 'Last seen '+(today?'today':day.format(date))+' at '+clock.format(date);
  }
  function render(d){
   rows=d.list;q('[data-lc-total]').textContent=String(d.unread);sidebarUnread(d.unread);renderList();
   const c=d.conversation;
   q('[data-lc-empty]').hidden=!!c;q('[data-lc-thread]').hidden=!c;
   if(!c){if(selected){drafts.delete(selected);selected=null;pending=null;sig='';seen.clear();composer.reset();media.disposeAudio(messages);messages.replaceChildren();form.reset();q('[data-lc-profile-dialog]').close();delete el.dataset.screen;renderList();search.focus({preventScroll:true});}return;}
   for(const [k,v] of Object.entries({name:c.name,'profile-name':c.name,avatar:c.name.slice(0,1).toUpperCase(),'header-avatar':c.name.slice(0,1).toUpperCase(),email:c.email,phone:c.phone,reference:c.reference,state:presenceLabel(c.presence)}))q('[data-lc-'+k+']').textContent=v;
   q('[data-lc-state]').dataset.online=String(c.presence?.online===true);
   q('[data-lc-state]').title=c.presence?.last_seen_at?'Last confirmed presence · Toronto time':'';
   form.hidden=false;composer.resize();
   const key=c.reference+':'+c.messages.map(m=>m.id+':'+Number(m.read)).join(',');
   if(key!==sig){
    const atEnd=messages.scrollHeight-messages.scrollTop-messages.clientHeight<65,initial=!sig||!sig.startsWith(c.reference+':'),previousTop=messages.scrollTop;sig=key;if(initial){media.disposeAudio(messages);messages.replaceChildren();}
    const existing=new Map(Array.from(messages.querySelectorAll('.lc-message'),n=>[n.dataset.messageId,n]));
    for(const m of c.messages){const old=existing.get(m.id);if(old){media.receipt(old,m,'visitor','lc-receipt');existing.delete(m.id);continue;}const n=node('div','lc-message',m.body);if(m.media){n.textContent='';const item=media.render(m,endpoint);if(item)n.append(item);if(m.body)n.append(node('p','pcm-caption',m.body));}n.dataset.sender=m.sender;const t=node('time','',new Date(m.at).toLocaleTimeString('en-CA',{timeZone:'America/Toronto',hour:'2-digit',minute:'2-digit'})+' · '+(m.sender==='admin'?'Panel':m.sender==='system'?'Automatic':'Visitor'));t.dateTime=m.at;n.dataset.messageId=m.id;if(m.sender==='visitor'&&!m.read)n.setAttribute('data-incoming-unread','');if(m.sender==='admin'){const tick=node('span','lc-receipt',m.read?'✓✓':'✓');tick.dataset.read=String(m.read);tick.title=m.read?'Seen':'Sent';tick.setAttribute('aria-label',tick.title);t.append(tick);}n.append(t);messages.append(n);}
    for(const old of existing.values()){media.disposeAudio(old);old.remove();}
    if(initial||atEnd)messages.scrollTop=messages.scrollHeight;else messages.scrollTop=previousTop;
   }
   queueReceipts();
  }
  async function api(payload,signal){
   const url=new URL(endpoint,location.origin);if(!payload&&selected)url.searchParams.set('reference',selected);
   const opt={credentials:'same-origin',cache:'no-store',signal};if(payload){opt.method='POST';if(payload.attachment){const {attachment,...fields}=payload;opt.body=media.payload(fields,attachment,el.dataset.csrf);}else{opt.headers={'Content-Type':'application/json'};opt.body=JSON.stringify({...payload,csrf:el.dataset.csrf});}}
   const r=await fetch(url,opt),d=await r.json();if(!r.ok)throw Error(d.error||'Unable to load chat.');return d;
  }
  function schedule(){clearTimeout(timer);if(!disposed&&!document.hidden)timer=setTimeout(refresh,3000);}
  async function refresh(){
   if(disposed||document.hidden||busy){schedule();return;}
   const e=++epoch;req?.abort();req=new AbortController();
   try{const d=await api(null,req.signal);if(e===epoch&&!disposed){render(d);feedback.textContent='';}}
   catch(err){if(err.name!=='AbortError'&&e===epoch&&!disposed)feedback.textContent=err.message;}
   finally{if(e===epoch)schedule();}
  }
  async function write(payload){
   if(busy||disposed)return false;busy=true;++epoch;req?.abort();clearTimeout(timer);feedback.textContent='';q('[data-lc-revoke-feedback]').textContent='';
   q('[data-lc-revoke-submit]').disabled=true;q('[data-lc-revoke-cancel]').disabled=true;q('[data-lc-revoke]').disabled=true;q('[data-lc-close-profile]').disabled=true;
   form.elements.body.disabled=true;composer.lock(true);
   try{const d=await api(payload);if(!disposed&&selected===payload.reference)render(d);return true;}
   catch(e){if(!disposed){if(payload.action==='revoke_chat')q('[data-lc-revoke-feedback]').textContent=e.message;else feedback.textContent=e.message;}return false;}
   finally{busy=false;q('[data-lc-revoke-submit]').disabled=false;q('[data-lc-revoke-cancel]').disabled=false;q('[data-lc-revoke]').disabled=false;q('[data-lc-close-profile]').disabled=false;form.elements.body.disabled=false;composer.lock(false);schedule();}
  }
  list.addEventListener('click',e=>{const b=e.target.closest('[data-reference]');if(!b||busy)return;if(selected)drafts.set(selected,{body:form.elements.body.value,pending:pending?.attachment?null:pending});composer.reset();media.disposeAudio(messages);selected=b.dataset.reference;const draft=drafts.get(selected);form.elements.body.value=draft?.body||'';pending=draft?.pending||null;sig='';seen.clear();el.dataset.screen='thread';q('[data-lc-thread]').hidden=true;q('[data-lc-empty]').hidden=false;renderList();refresh();});
  search.addEventListener('input',renderList);filters.forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.lcFilter;filters.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderList();}));
  form.addEventListener('submit',async e=>{e.preventDefault();const body=form.elements.body.value.trim(),attachment=composer.get();if(!selected||composer.recording()||(!body&&!attachment))return;if(!pending||pending.body!==body||pending.attachment!==attachment)pending={body,attachment,request_id:id()};const focus=document.activeElement===form.elements.body,current=selected;if(await write({action:'send',reference:selected,...pending})){pending=null;composer.reset();form.reset();messages.scrollTop=messages.scrollHeight;}if(focus&&!disposed&&selected===current&&!document.hidden&&(document.activeElement===document.body||form.contains(document.activeElement)))form.elements.body.focus({preventScroll:true});});
  q('[data-lc-back]').addEventListener('click',()=>{if(busy)return;const previous=selected;if(previous)drafts.set(previous,{body:form.elements.body.value,pending:pending?.attachment?null:pending});composer.reset();media.disposeAudio(messages);selected=null;pending=null;sig='';seen.clear();delete el.dataset.screen;form.reset();messages.replaceChildren();q('[data-lc-thread]').hidden=true;q('[data-lc-empty]').hidden=false;renderList();Array.from(list.querySelectorAll('[data-reference]')).find(n=>n.dataset.reference===previous)?.focus({preventScroll:true});refresh();});
  const profile=q('[data-lc-profile-dialog]');
  function revokeConfirmation(show){
   q('[data-lc-revoke-summary]').hidden=show;q('[data-lc-revoke-confirm]').hidden=!show;q('[data-lc-revoke-feedback]').textContent='';
   if(show)q('[data-lc-revoke-cancel]').focus({preventScroll:true});
  }
  q('[data-lc-open-profile]').addEventListener('click',()=>{if(selected&&!profile.open){revokeConfirmation(false);profile.showModal();}});
  q('[data-lc-close-profile]').addEventListener('click',()=>{if(!busy)profile.close();});
  q('[data-lc-revoke]').addEventListener('click',()=>{if(selected&&!busy)revokeConfirmation(true);});
  q('[data-lc-revoke-cancel]').addEventListener('click',()=>{if(!busy){revokeConfirmation(false);q('[data-lc-revoke]').focus({preventScroll:true});}});
  q('[data-lc-revoke-submit]').addEventListener('click',async()=>{if(!selected||busy)return;const reference=selected;if(await write({action:'revoke_chat',reference})){drafts.delete(reference);if(!disposed){feedback.textContent='Conversation revoked.';if(profile.open)profile.close();}}});
  profile.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  profile.addEventListener('close',queueReceipts);
  messages.addEventListener('scroll',queueReceipts,{passive:true});
  window.addEventListener('focus',queueReceipts);
  function visibility(){if(document.hidden){composer.suspend();media.stopAudio(messages);clearTimeout(timer);++epoch;req?.abort();}else refresh();}
  document.addEventListener('visibilitychange',visibility);
  const target=new URLSearchParams(location.search).get('reference');
  if(/^[a-f0-9]{24}$/.test(target||'')){selected=target;el.dataset.screen='thread';}
  refresh();
  return ()=>{composer.reset();media.disposeAudio(messages);disposed=true;++epoch;req?.abort();clearTimeout(timer);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('focus',queueReceipts);cancelAnimationFrame(receiptFrame);if(profile.open)profile.close();};
 };
})();
