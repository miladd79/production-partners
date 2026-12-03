(()=>{
 const root=document.querySelector('[data-pp-chat]');if(!root||document.documentElement.dataset.heatmapPreview==='1'||window.top!==window.self)return;
 const q=s=>root.querySelector(s),launch=q('.pp-chat-launch'),panel=q('.pp-chat-panel'),start=q('[data-chat-start]'),thread=q('[data-chat-thread]'),send=q('[data-chat-send]'),messages=q('[data-chat-messages]'),err=q('[data-chat-error]'),loading=q('[data-chat-loading]');
 const closeButton=q('[data-chat-close]'),fullscreen=matchMedia('(max-width:1024px), (pointer:coarse) and (max-width:1366px)'),viewport=window.visualViewport;
 let opened=false,ready=false,busy=false,timer=0,request=null,epoch=0,ref=null,signature='',pending=null,panelChange=0,wa=null,ackInFlight=false,seen=new Set(),receiptFrame=0,activeConversation=false,unreadCount=0;
 const media=window.PPChatMedia,composer=media.composer(send);
 const notify=window.PPChatNotification,incoming=notify?.observe||(()=>false);
 const endpoint='/api/chat/index.php',badge=q('.pp-chat-unread'),announcement=q('[data-chat-announcement]');
 function updateUnread(value){
  const count=Number.isSafeInteger(value)&&value>=0?value:0;
  if(count!==unreadCount){announcement.textContent=count?count+' unread support '+(count===1?'message':'messages'):'';unreadCount=count;}
  notify?.setUnread(count);notify?.setActive(activeConversation);
  badge.hidden=count===0;badge.textContent=count>99?'99+':String(count);
  root.toggleAttribute('data-unread',count>0);
  launch.setAttribute('aria-label',(opened?'Minimize live chat':'Open live chat')+(count?' — '+count+' unread '+(count===1?'message':'messages'):''));
 }
 const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 const error=s=>{err.textContent=s||'';err.hidden=!s;};
 function receipts(){
  if(!opened||panel.inert||busy||ackInFlight||!ref||document.hidden||!document.hasFocus()||thread.hidden)return;
  const box=messages.getBoundingClientRect();
  const top=Math.max(box.top,viewport?.offsetTop??0);
  const bottom=Math.min(box.bottom,(viewport?.offsetTop??0)+(viewport?.height??innerHeight));
  const left=Math.max(box.left,viewport?.offsetLeft??0);
  const right=Math.min(box.right,(viewport?.offsetLeft??0)+(viewport?.width??innerWidth));
  if(bottom<=top||right<=left)return;
  const ids=Array.from(messages.querySelectorAll('[data-incoming-unread]')).filter(n=>{
   const r=n.getBoundingClientRect();
   return r.height>0&&r.bottom>top&&r.top<bottom&&r.right>left&&r.left<right&&!seen.has(n.dataset.messageId);
  }).slice(0,100).map(n=>n.dataset.messageId);
  if(!ids.length)return;
  const current=ref;ackInFlight=true;api({action:'read',reference:current,ids}).then(()=>{if(ref===current)ids.forEach(id=>seen.add(id));}).catch(e=>{if(e.resetChat&&ref===current&&!busy){resetConversation();ready=false;refresh();}}).finally(()=>{ackInFlight=false;});
 }
 function queueReceipts(){cancelAnimationFrame(receiptFrame);receiptFrame=requestAnimationFrame(receipts);}
 function resetConversation(){
  const hadConversation=!!ref||activeConversation;
  ref=null;activeConversation=false;signature='';pending=null;seen.clear();cancelAnimationFrame(receiptFrame);
  composer.reset();media.disposeAudio(messages);send.reset();messages.querySelectorAll('.pp-chat-message').forEach(n=>n.remove());
  if(hadConversation)start.reset();
  start.hidden=false;thread.hidden=true;updateUnread(0);
 }
 function render(data){
  ready=true;loading.hidden=true;const c=data.conversation;wa=c?.whatsapp||data.whatsapp||null;
  if(!c){incoming('0');resetConversation();return;}
  incoming(c.latest_incoming);
  activeConversation=true;updateUnread(c?.unread_visitor??0);
  start.hidden=true;thread.hidden=false;
  if(ref!==c.reference){ref=c.reference;signature='';pending=null;seen.clear();composer.reset();media.disposeAudio(messages);send.reset();messages.querySelectorAll('.pp-chat-message').forEach(n=>n.remove());}
  const sig=c.messages.map(m=>m.id+':'+Number(m.read)).join(',');
  if(sig!==signature){
   const atEnd=messages.scrollHeight-messages.scrollTop-messages.clientHeight<65;
   const initial=!signature,previousTop=messages.scrollTop;signature=sig;
   const existing=new Map(Array.from(messages.querySelectorAll('.pp-chat-message'),n=>[n.dataset.messageId,n]));
   for(const m of c.messages){
    const old=existing.get(m.id);if(old){media.receipt(old,m,'admin','pp-chat-receipt');existing.delete(m.id);continue;}
    const div=document.createElement('div');div.className='pp-chat-message';div.dataset.sender=m.sender;div.dataset.messageId=m.id;div.textContent=m.body;if(m.media){div.textContent='';const item=media.render(m,endpoint);if(item)div.append(item);if(m.body){const caption=document.createElement('p');caption.className='pcm-caption';caption.textContent=m.body;div.append(caption);}}if(m.sender==='admin'&&!m.read)div.setAttribute('data-incoming-unread','');
    const time=document.createElement('time');time.dateTime=m.at;time.textContent=new Date(m.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});if(m.sender==='visitor'){const tick=document.createElement('span');tick.className='pp-chat-receipt';tick.textContent=m.read?'✓✓':'✓';tick.dataset.read=String(m.read);tick.title=m.read?'Seen':'Sent';tick.setAttribute('aria-label',tick.title);time.append(tick);}div.append(time);
    if(m.sender==='system'&&wa&&/^https:\/\/wa\.me\/[1-9][0-9]{7,14}$/.test(wa)){const a=document.createElement('a');a.href=wa;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Continue on WhatsApp ↗';div.append(a);}
    messages.append(div);
   }
   for(const old of existing.values()){media.disposeAudio(old);old.remove();}
   if(initial||atEnd)messages.scrollTop=messages.scrollHeight;else messages.scrollTop=previousTop;
  }
  send.hidden=false;composer.resize();queueReceipts();
 }
 async function api(payload,signal,summary=false){
  const options={credentials:'same-origin',cache:'no-store',signal,headers:{}};
  if(!document.hidden)options.headers['X-PP-Chat-Presence']='1';
  if(payload){options.method='POST';if(payload.attachment){const {attachment,...fields}=payload;options.body=media.payload(fields,attachment);}else{options.headers['Content-Type']='application/json';options.body=JSON.stringify(payload);}}
  const r=await fetch(endpoint+(summary?'?mode=status':''),options),d=await r.json();if(!r.ok){const e=Error(d.error||'Unable to connect.');e.resetChat=d.reset_chat===true;e.status=r.status;throw e;}return d;
 }
 function schedule(){clearTimeout(timer);if(!document.hidden||(activeConversation&&notify?.background()))timer=setTimeout(refresh,document.hidden?10000:opened?3500:activeConversation?8000:30000);}
 async function refresh(){
  if((document.hidden&&(!activeConversation||!notify?.background()))||busy){schedule();return;}
  const summary=!opened||document.hidden,ticket=++epoch;request?.abort();request=new AbortController();
  try{const data=await api(null,request.signal,summary);if(ticket===epoch){
    if(summary){incoming(data.latest_incoming);if(data.active!==true&&(ref||activeConversation)){resetConversation();ready=false;}else activeConversation=data.active===true;updateUnread(data.unread_visitor);}
    else if(!summary&&opened&&!document.hidden){render(data);error('');}
  }}
  catch(e){if(e.name!=='AbortError'&&ticket===epoch&&opened){loading.hidden=true;error(e.message||'Connection unavailable. Retrying…');}}
  finally{if(ticket===epoch)schedule();}
 }
 function sizeFullscreenPanel(){
  if(!fullscreen.matches||!viewport)return;
  const normalZoom=viewport.scale===1;
  panel.style.setProperty('--chat-viewport-height',normalZoom?`${viewport.height}px`:'');
  panel.style.setProperty('--chat-viewport-top',normalZoom?`${viewport.offsetTop}px`:'');
 }
 function showPanel(){
  const modal=fullscreen.matches;
  launch.inert=!modal;
  if(panel.open){
   if(panel.matches(':modal')===modal)return;
   panel.close();
  }
  closeButton.setAttribute('aria-label',modal?'Close chat':'Minimize chat');
  if(modal){sizeFullscreenPanel();panel.showModal();}else panel.show();
 }
 function toggle(value){
  if(opened===value)return;
  const change=++panelChange;
  opened=value;launch.setAttribute('aria-expanded',String(value));updateUnread(unreadCount);
  clearTimeout(timer);
  if(value){
   panel.inert=false;
   if(!ready){loading.hidden=false;start.hidden=true;thread.hidden=true;}
   showPanel();
   // Let the browser resolve the starting position before applying the open state.
   panel.getBoundingClientRect();
   root.setAttribute('data-open','');
   closeButton.focus({preventScroll:true});
   refresh();
   return;
  }
  composer.suspend();media.stopAudio(messages);
  root.removeAttribute('data-open');panel.inert=true;launch.inert=false;
  if(!panel.matches(':modal'))launch.focus({preventScroll:true});
  const finishClose=()=>{
   if(change!==panelChange)return;
   panel.close();
   launch.focus({preventScroll:true});
  };
  const animations=panel.getAnimations();
  if(animations.length)Promise.allSettled(animations.map(animation=>animation.finished)).then(finishClose);
  else finishClose();
  if(!busy){++epoch;request?.abort();refresh();}else schedule();
 }
 async function write(payload,form){
  if(busy)return false;busy=true;clearTimeout(timer);++epoch;request?.abort();error('');
  const controls=Array.from(form.querySelectorAll('button, input, textarea'));controls.forEach(n=>n.disabled=true);if(form===send)composer.lock(true);
  try{const d=await api(payload);render(d);return true;}
  catch(e){if(e.resetChat){resetConversation();ready=false;if(opened){loading.hidden=false;start.hidden=true;}}error(e.message||'Message could not be sent. Try again.');return false;}
  finally{controls.forEach(n=>n.disabled=false);if(form===send)composer.lock(false);busy=false;if(!ready&&opened)refresh();else schedule();}
 }
 launch.addEventListener('click',()=>{if(!opened&&activeConversation)notify?.requestVisitorDesktop();toggle(!opened);});closeButton.addEventListener('click',()=>toggle(false));
 panel.addEventListener('cancel',e=>{e.preventDefault();toggle(false);});
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&opened){e.preventDefault();e.stopPropagation();toggle(false);}});
 fullscreen.addEventListener('change',()=>{
  if(!opened)return;
  const focused=panel.contains(document.activeElement)?document.activeElement:closeButton;
  showPanel();
  focused.focus({preventScroll:true});
 });
 const resizePanel=()=>{if(panel.open){sizeFullscreenPanel();queueReceipts();}};
 viewport?.addEventListener('resize',resizePanel);
 viewport?.addEventListener('scroll',resizePanel);
 start.addEventListener('submit',async e=>{e.preventDefault();if(!ready||busy)return;notify?.requestVisitorDesktop();const f=new FormData(start);if(await write({action:'start',name:f.get('name'),email:f.get('email'),phone:f.get('phone'),notice:f.get('notice')==='on',telegram_notice:'telegram-support-v1',marketing_email:f.get('marketing_email')==='on',marketing_notice:'chat-email-v2'},start)){start.reset();send.elements.body.focus({preventScroll:true});}});
 send.addEventListener('submit',async e=>{e.preventDefault();const body=send.elements.body.value.trim(),attachment=composer.get();if(!ref||composer.recording()||(!body&&!attachment))return;if(!pending||pending.body!==body||pending.attachment!==attachment)pending={body,attachment,request_id:id()};const focus=document.activeElement===send.elements.body,current=ref;if(await write({action:'send',reference:ref,...pending},send)){pending=null;composer.reset();send.reset();messages.scrollTop=messages.scrollHeight;}if(focus&&opened&&ref===current&&!document.hidden&&(document.activeElement===document.body||send.contains(document.activeElement)))send.elements.body.focus({preventScroll:true});});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){composer.suspend();media.stopAudio(messages);clearTimeout(timer);if(!busy){++epoch;request?.abort();refresh();}}else refresh();});
 window.addEventListener('pp-chat-notification-change',()=>{if(!busy){++epoch;request?.abort();refresh();}});
 window.addEventListener('pp-chat-push-refresh',()=>{if(!busy)refresh();});
 window.addEventListener('pp-chat-open',()=>{if(!opened)toggle(true);else refresh();});
 panel.addEventListener('transitionend',e=>{if(e.target===panel)queueReceipts();});
 messages.addEventListener('scroll',queueReceipts,{passive:true});window.addEventListener('focus',queueReceipts);
 root.hidden=false;if(new URLSearchParams(location.search).get('chat')==='open')toggle(true);else refresh();
})();
