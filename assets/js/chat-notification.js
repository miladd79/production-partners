/* Shared incoming message sound. No sound on the initial snapshot or read receipts. */
(()=>{
 const SOURCE='/assets/audio/chat-receive.mp3?v=14.3.4.1';
 const normalize=v=>typeof v==='string'&&/^(0|[1-9]\d{0,19})$/.test(v)?v:null;
 const greater=(a,b)=>a.length>b.length||(a.length===b.length&&a>b);
 function tracker(onNew){
  let high=null;
  return value=>{const next=normalize(value);if(next===null)return false;if(high===null){high=next;return false;}if(!greater(next,high))return false;high=next;onNew();return true;};
 }
 let context=null,buffer=null,loading=null,lastPlayed=0;
 function unlock(){
  const Context=window.AudioContext||window.webkitAudioContext;if(!Context)return;
  try{
   context??=new Context();
   if(context.state!=='running')context.resume().catch(()=>{});
   if(!buffer&&!loading)loading=fetch(SOURCE,{cache:'force-cache',credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('Sound unavailable');return r.arrayBuffer();}).then(data=>context.decodeAudioData(data)).then(data=>{buffer=data;}).catch(()=>{}).finally(()=>{loading=null;});
  }catch{}
 }
 function play(){
  if(!context||context.state!=='running'||!buffer||document.hidden)return;
  const now=performance.now();if(now-lastPlayed<1500&&lastPlayed!==0)return;lastPlayed=now;
  try{const source=context.createBufferSource(),gain=context.createGain();source.buffer=buffer;gain.gain.value=.65;source.connect(gain);gain.connect(context.destination);source.onended=()=>{source.disconnect();gain.disconnect();};source.start();}catch{}
 }
 document.addEventListener('pointerdown',unlock,{passive:true});
 document.addEventListener('keydown',unlock);
 window.PPChatNotification={tracker,play};
 // The console polls a lightweight authenticated endpoint on every unlocked workspace page.
 if(document.documentElement.dataset.heatmapPreview==='1'||window.top!==window.self)return;
 if(location.pathname.startsWith('/partner-console/')&&document.querySelector('#pp-workspace')){
  const observe=tracker(play);let timer=0,request=null,stopped=false,epoch=0;
  function schedule(){clearTimeout(timer);if(!stopped&&!document.hidden)timer=setTimeout(poll,4000);}
  async function poll(){
   if(stopped||document.hidden)return;clearTimeout(timer);const ticket=++epoch;request?.abort();request=new AbortController();
   try{const r=await fetch('/partner-console/chat-api.php?mode=notification',{credentials:'same-origin',cache:'no-store',signal:request.signal});if(ticket!==epoch)return;if(r.status===401||r.status===403){stopped=true;return;}if(r.ok){const data=await r.json();if(ticket===epoch&&!document.hidden)observe(data.latest_incoming);}}catch{}finally{if(ticket===epoch)schedule();}
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(timer);++epoch;request?.abort();}else poll();});poll();
 }
})();
