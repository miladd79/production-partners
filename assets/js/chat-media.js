/* Shared, private attachment composer and message player. No browser storage. */
(()=>{
 const create=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const clock=s=>Number.isFinite(s)&&s>=0?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'--:--';
 const stopAudio=root=>root.querySelectorAll('audio').forEach(a=>a.pause());
 function player(url){
  const wrap=create('div','pcm-player'),audio=create('audio'),play=create('button','pcm-play','▶'),seek=create('input','pcm-seek'),time=create('span','pcm-time','0:00 / --:--'),status=create('span','pcm-audio-status');
  audio.preload='metadata';audio.src=url;audio.hidden=true;play.type='button';play.setAttribute('aria-label','Play voice message');
  seek.type='range';seek.min='0';seek.max='1000';seek.value='0';seek.disabled=true;seek.setAttribute('aria-label','Playback position');
  const update=()=>{const duration=audio.duration;seek.disabled=!Number.isFinite(duration)||duration<=0;if(!seek.disabled)seek.value=String(Math.max(0,Math.min(1000,Math.round(audio.currentTime/duration*1000))));time.textContent=clock(audio.currentTime)+' / '+clock(duration);};
  play.addEventListener('click',async()=>{try{if(audio.paused){for(const a of document.querySelectorAll('.pcm-player audio'))if(a!==audio)a.pause();await audio.play();}else audio.pause();}catch{status.textContent='Playback unavailable in this browser.';}});
  seek.addEventListener('input',()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number(seek.value)/1000*audio.duration;});
  audio.addEventListener('play',()=>{play.textContent='Ⅱ';play.setAttribute('aria-label','Pause voice message');status.textContent='';});
  for(const ev of ['pause','ended'])audio.addEventListener(ev,()=>{play.textContent='▶';play.setAttribute('aria-label','Play voice message');update();});
  for(const ev of ['loadedmetadata','durationchange','timeupdate'])audio.addEventListener(ev,update);
  audio.addEventListener('error',()=>{status.textContent='Voice playback unavailable in this browser.';});
  const controls=create('div','pcm-player-controls');const track=create('div','pcm-track');track.append(seek,time);controls.append(play,track);wrap.append(audio,controls,status);return wrap;
 }
 function render(message,endpoint){
  if(!message.media||!/^[1-9]\d*$/.test(message.id))return null;
  const url=endpoint+'?mode=media&id='+encodeURIComponent(message.id);
  if(message.media.kind==='voice'){const wrap=player(url);const open=create('a','pcm-open-audio','Open audio');open.href=url;open.target='_blank';open.rel='noopener noreferrer';wrap.append(open);return wrap;}
  if(message.media.kind!=='image')return null;
  const link=create('a','pcm-image-link');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label','Open attached image in a new tab');
  const img=create('img','pcm-image');img.alt='Attached image';img.loading='lazy';img.decoding='async';if(message.media.width&&message.media.height){img.width=message.media.width;img.height=message.media.height;}img.src=url;
  img.addEventListener('error',()=>{img.hidden=true;link.textContent='Image unavailable';});link.append(img);return link;
 }
 function composer(form){
  const q=s=>form.querySelector(s),preview=q('[data-pcm-preview]'),content=q('[data-pcm-content]'),recording=q('[data-pcm-recording]'),status=q('[data-pcm-status]'),input=q('[data-pcm-file]'),image=q('[data-pcm-image]'),mic=q('[data-pcm-mic]'),stop=q('[data-pcm-stop]'),cancel=q('[data-pcm-cancel]');
  let attachment=null,url=null,stream=null,recorder=null,timer=0,epoch=0,started=0,locked=false,requesting=false;
  const text=s=>status.textContent=s||'';
  function sync(){image.disabled=locked||requesting||!!recorder;mic.disabled=locked||requesting||!!recorder;stop.disabled=locked;cancel.disabled=locked;const submit=form.querySelector('[type=submit]');if(submit)submit.disabled=locked||requesting||!!recorder;q('[data-pcm-remove]').disabled=locked;}
  function clearPreview(){stopAudio(content);content.replaceChildren();if(url)URL.revokeObjectURL(url);url=null;attachment=null;preview.hidden=true;input.value='';}
  function setFile(blob,kind){
   clearPreview();attachment={blob,kind};url=URL.createObjectURL(blob);
   if(kind==='image'){const img=create('img','pcm-preview-image');img.src=url;img.alt='Image preview';content.append(img,create('span','pcm-preview-label','Image · '+(blob.size/1048576).toFixed(1)+' MB'));}
   else content.append(player(url));
   preview.hidden=false;text('');sync();
  }
  function release(){clearInterval(timer);timer=0;stream?.getTracks().forEach(t=>t.stop());stream=null;recorder=null;requesting=false;recording.hidden=true;sync();}
  function reset(){++epoch;const old=recorder;if(old&&old.state!=='inactive')try{old.stop();}catch{}release();clearPreview();text('');sync();}
  function finish(){if(recorder&&recorder.state==='recording')recorder.stop();}
  image.addEventListener('click',()=>{if(!locked&&!recorder)input.click();});
  input.addEventListener('change',()=>{const f=input.files?.[0];if(!f||locked)return;if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>10485760||f.size===0){text('Choose a JPEG, PNG or WebP image up to 10 MB.');input.value='';return;}setFile(f,'image');});
  q('[data-pcm-remove]').addEventListener('click',()=>{if(!locked){clearPreview();text('');sync();}});
  mic.addEventListener('click',async()=>{
   if(locked||recorder||requesting)return;
   if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){text('Voice recording needs a supported browser and a secure connection.');return;}
   const ticket=++epoch;requesting=true;text('Waiting for microphone permission…');sync();
   try{
    const s=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
    if(ticket!==epoch){s.getTracks().forEach(t=>t.stop());return;}stream=s;
    const mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/webm'].find(v=>MediaRecorder.isTypeSupported(v));
    if(!mime)throw Error('No supported recording format.');
    const r=new MediaRecorder(s,{mimeType:mime,audioBitsPerSecond:64000});recorder=r;const parts=[];let bytes=0;
    r.addEventListener('dataavailable',e=>{if(ticket===epoch&&e.data.size){parts.push(e.data);bytes+=e.data.size;if(bytes>5242880)finish();}});
    r.addEventListener('error',()=>{if(ticket===epoch){reset();text('Recording failed. Please try again.');}});
    r.addEventListener('stop',()=>{if(ticket!==epoch)return;const blob=new Blob(parts,{type:r.mimeType||mime});release();if(!blob.size||blob.size>5242880){text('Recording is empty or exceeds 5 MB.');return;}setFile(blob,'voice');});
    clearPreview();requesting=false;r.start(250);started=performance.now();recording.hidden=false;q('[data-pcm-clock]').textContent='0:00';text('');sync();
    timer=setInterval(()=>{const sec=(performance.now()-started)/1000;q('[data-pcm-clock]').textContent=clock(Math.min(120,sec));if(sec>=120)finish();},200);
   }catch(e){if(ticket===epoch){release();text(e.name==='NotAllowedError'?'Microphone permission was denied.':'Microphone unavailable. Check your browser permissions.');}}
  });
  stop.addEventListener('click',finish);cancel.addEventListener('click',reset);
  return {get:()=>attachment,recording:()=>!!recorder||requesting,reset,lock:v=>{locked=v;sync();},pause:()=>stopAudio(form),suspend:()=>{if(recorder||requesting)reset();else stopAudio(form);}};
 }
 function payload(data,attachment,csrf){
  const form=new FormData();for(const [key,value] of Object.entries({...data,action:'send_media',kind:attachment.kind,...(csrf?{csrf}:{})}))form.append(key,String(value));
  form.append('attachment',attachment.blob,attachment.kind==='image'?'image':'voice');return form;
 }
 function receipt(n,m,own,cls){
  n.toggleAttribute('data-incoming-unread',m.sender===own&&!m.read);
  const tick=n.querySelector('.'+cls);if(tick){tick.textContent=m.read?'✓✓':'✓';tick.dataset.read=String(m.read);tick.title=m.read?'Seen':'Sent';tick.setAttribute('aria-label',tick.title);}
 }
 window.PPChatMedia={composer,payload,render,receipt,stopAudio};
})();
