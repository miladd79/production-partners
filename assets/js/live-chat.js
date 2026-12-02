(()=>{
 const root=document.querySelector('[data-pp-chat]');if(!root||document.documentElement.dataset.heatmapPreview==='1'||window.top!==window.self)return;
 const q=s=>root.querySelector(s),launch=q('.pp-chat-launch'),panel=q('.pp-chat-panel'),start=q('[data-chat-start]'),thread=q('[data-chat-thread]'),send=q('[data-chat-send]'),messages=q('[data-chat-messages]'),err=q('[data-chat-error]'),loading=q('[data-chat-loading]'),newButton=q('[data-chat-new]');
 let opened=false,ready=false,busy=false,timer=0,request=null,epoch=0,ref=null,signature='',pending=null,hideTimer=0,wa=null;
 const endpoint='/api/chat/index.php';
 const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 const error=s=>{err.textContent=s||'';err.hidden=!s;};
 function render(data){
  ready=true;loading.hidden=true;const c=data.conversation;wa=c?.whatsapp||data.whatsapp||null;
  start.hidden=!!c;thread.hidden=!c;
  if(!c){ref=null;signature='';return;}
  if(ref!==c.reference){ref=c.reference;signature='';pending=null;send.reset();}
  const sig=c.messages.map(m=>m.id).join(',');
  if(sig!==signature){
   const atEnd=messages.scrollHeight-messages.scrollTop-messages.clientHeight<65;
   const initial=!signature;signature=sig;messages.querySelectorAll('.pp-chat-message').forEach(n=>n.remove());
   for(const m of c.messages){
    const div=document.createElement('div');div.className='pp-chat-message';div.dataset.sender=m.sender;div.textContent=m.body;
    const time=document.createElement('time');time.dateTime=m.at;time.textContent=new Date(m.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});div.append(time);
    if(m.sender==='system'&&wa&&/^https:\/\/wa\.me\/[1-9][0-9]{7,14}$/.test(wa)){const a=document.createElement('a');a.href=wa;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Continue on WhatsApp ↗';div.append(a);}
    messages.append(div);
   }
   if(initial||atEnd)messages.scrollTop=messages.scrollHeight;
  }
  send.hidden=c.status==='resolved';newButton.hidden=c.status!=='resolved';
 }
 async function api(payload,signal){
  const options={credentials:'same-origin',cache:'no-store',signal};
  if(payload){options.method='POST';options.headers={'Content-Type':'application/json'};options.body=JSON.stringify(payload);}
  const r=await fetch(endpoint,options),d=await r.json();if(!r.ok)throw Error(d.error||'Unable to connect.');return d;
 }
 function schedule(){clearTimeout(timer);if(opened&&!document.hidden)timer=setTimeout(refresh,3500);}
 async function refresh(){
  if(!opened||document.hidden||busy){schedule();return;}
  const ticket=++epoch;request?.abort();request=new AbortController();
  try{const data=await api(null,request.signal);if(ticket===epoch&&opened){render(data);error('');}}
  catch(e){if(e.name!=='AbortError'&&ticket===epoch&&opened){loading.hidden=true;error(e.message||'Connection unavailable. Retrying…');}}
  finally{if(ticket===epoch)schedule();}
 }
 function toggle(value){
  opened=value;launch.setAttribute('aria-expanded',String(value));launch.setAttribute('aria-label',value?'Minimize live chat':'Open live chat');
  clearTimeout(hideTimer);clearTimeout(timer);
  if(value){panel.hidden=false;panel.inert=false;requestAnimationFrame(()=>{if(opened){root.setAttribute('data-open','');q('[data-chat-close]').focus({preventScroll:true});}});refresh();}
  else{root.removeAttribute('data-open');panel.inert=true;launch.focus({preventScroll:true});hideTimer=setTimeout(()=>{if(!opened)panel.hidden=true;},290);if(!busy){++epoch;request?.abort();}}
 }
 async function write(payload,form){
  if(busy)return false;busy=true;clearTimeout(timer);++epoch;request?.abort();error('');
  const controls=Array.from(form.querySelectorAll('button, input, textarea'));controls.forEach(n=>n.disabled=true);
  try{const d=await api(payload);render(d);return true;}
  catch(e){error(e.message||'Message could not be sent. Try again.');return false;}
  finally{controls.forEach(n=>n.disabled=false);busy=false;schedule();}
 }
 launch.addEventListener('click',()=>toggle(!opened));q('[data-chat-close]').addEventListener('click',()=>toggle(false));
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&opened){e.stopPropagation();toggle(false);}});
 start.addEventListener('submit',async e=>{e.preventDefault();if(!ready)return;const f=new FormData(start);if(await write({action:'start',name:f.get('name'),email:f.get('email'),phone:f.get('phone'),notice:f.get('notice')==='on'},start)){start.reset();send.elements.body.focus({preventScroll:true});}});
 send.addEventListener('submit',async e=>{e.preventDefault();const body=send.elements.body.value.trim();if(!body)return;if(!pending||pending.body!==body)pending={body,request_id:id()};if(await write({action:'send',...pending},send)){pending=null;send.reset();messages.scrollTop=messages.scrollHeight;}});
 newButton.addEventListener('click',async()=>{if(await write({action:'new'},thread)){start.reset();start.elements.name.focus({preventScroll:true});}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(timer);if(!busy){++epoch;request?.abort();}}else if(opened)refresh();});
 root.hidden=false;
})();
