(()=>{
 window.PPConsoleChat=function(root){
  const el=root.querySelector('[data-live-chat]');if(!el)return null;
  const q=s=>el.querySelector(s),list=q('[data-lc-list]'),messages=q('[data-lc-messages]'),form=q('[data-lc-compose]'),feedback=q('[data-lc-feedback]'),search=q('[data-lc-search]'),filters=Array.from(el.querySelectorAll('[data-lc-filter]'));
  let selected=null,filter='all',rows=[],timer=0,req=null,epoch=0,disposed=false,busy=false,sig='',listSig='',pending=null,ack=null,drafts=new Map();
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
  function render(d){
   rows=d.list;q('[data-lc-total]').textContent=String(d.unread);renderList();
   const c=d.conversation;
   q('[data-lc-empty]').hidden=!!c;q('[data-lc-thread]').hidden=!c;q('[data-lc-profile]').hidden=!c;q('[data-lc-profile-empty]').hidden=!!c;
   if(!c)return;
   for(const [k,v] of Object.entries({name:c.name,'profile-name':c.name,avatar:c.name.slice(0,1).toUpperCase(),email:c.email,phone:c.phone,reference:c.reference,state:c.status==='waiting'?'Waiting for reply':c.status==='active'?'Active conversation':'Resolved conversation'}))q('[data-lc-'+k+']').textContent=v;
   form.hidden=c.status==='resolved';q('[data-lc-resolve]').hidden=c.status==='resolved';
   const key=c.reference+':'+c.messages.map(m=>m.id).join(',');
   if(key!==sig){
    const atEnd=messages.scrollHeight-messages.scrollTop-messages.clientHeight<65,initial=!sig||!sig.startsWith(c.reference+':');sig=key;messages.replaceChildren();
    for(const m of c.messages){const n=node('div','lc-message',m.body);n.dataset.sender=m.sender;const t=node('time','',new Date(m.at).toLocaleTimeString('en-CA',{timeZone:'America/Toronto',hour:'2-digit',minute:'2-digit'})+' · '+(m.sender==='admin'?'Panel':m.sender==='system'?'Automatic':'Visitor'));t.dateTime=m.at;n.append(t);messages.append(n);}
    if(initial||atEnd)messages.scrollTop=messages.scrollHeight;
   }
   const last=c.messages.at(-1)?.id;
   if(c.unread_admin>0&&last&&ack!==c.reference+':'+last){ack=c.reference+':'+last;const mark=ack;api({action:'read',reference:c.reference,last_id:last}).catch(()=>{if(ack===mark)ack=null;});}
  }
  async function api(payload,signal){
   const url=new URL(endpoint,location.origin);if(!payload&&selected)url.searchParams.set('reference',selected);
   const opt={credentials:'same-origin',cache:'no-store',signal};if(payload){opt.method='POST';opt.headers={'Content-Type':'application/json'};opt.body=JSON.stringify({...payload,csrf:el.dataset.csrf});}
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
   if(busy||disposed)return false;busy=true;++epoch;req?.abort();clearTimeout(timer);feedback.textContent='';
   form.elements.body.disabled=true;form.querySelector('button').disabled=true;q('[data-lc-resolve]').disabled=true;
   try{const d=await api(payload);if(!disposed&&selected===payload.reference)render(d);return true;}
   catch(e){if(!disposed)feedback.textContent=e.message;return false;}
   finally{busy=false;form.elements.body.disabled=false;form.querySelector('button').disabled=false;q('[data-lc-resolve]').disabled=false;schedule();}
  }
  list.addEventListener('click',e=>{const b=e.target.closest('[data-reference]');if(!b||busy)return;if(selected)drafts.set(selected,{body:form.elements.body.value,pending});selected=b.dataset.reference;const draft=drafts.get(selected);form.elements.body.value=draft?.body||'';pending=draft?.pending||null;sig='';ack=null;q('[data-lc-thread]').hidden=true;q('[data-lc-profile]').hidden=true;q('[data-lc-empty]').hidden=false;renderList();refresh();});
  search.addEventListener('input',renderList);filters.forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.lcFilter;filters.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderList();}));
  form.addEventListener('submit',async e=>{e.preventDefault();const body=form.elements.body.value.trim();if(!selected||!body)return;if(!pending||pending.body!==body)pending={body,request_id:id()};if(await write({action:'send',reference:selected,...pending})){pending=null;form.reset();messages.scrollTop=messages.scrollHeight;}});
  q('[data-lc-resolve]').addEventListener('click',()=>{if(selected&&window.confirm('Resolve this conversation? The visitor will be able to start a new one.'))write({action:'resolve',reference:selected});});
  function visibility(){if(document.hidden){clearTimeout(timer);++epoch;req?.abort();}else refresh();}
  document.addEventListener('visibilitychange',visibility);refresh();
  return ()=>{disposed=true;++epoch;req?.abort();clearTimeout(timer);document.removeEventListener('visibilitychange',visibility);};
 };
})();
