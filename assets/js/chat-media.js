/* Shared, private attachment composer and message player. No browser storage. */
(()=>{
 const create=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const clock=s=>Number.isFinite(s)&&s>=0?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'--:--';
 const stopAudio=root=>root.querySelectorAll('audio').forEach(a=>a.pause());
 const cleanups=new WeakMap();
 const disposeAudio=root=>{for(const p of root.querySelectorAll('.pcm-player'))cleanups.get(p)?.();};
 const BAR_COUNT=24;
 // RMS envelope from actual decoded audio samples.
 function waveform(buffer,count=BAR_COUNT){
  const length=buffer.length,channels=buffer.numberOfChannels;
  if(!length||!channels)return Array(count).fill(5);
  const data=Array.from({length:Math.min(channels,2)},(_,i)=>buffer.getChannelData(i));
  const levels=Array.from({length:count},(_,i)=>{
   const start=Math.floor(i*length/count),end=Math.max(start+1,Math.floor((i+1)*length/count));let sum=0,n=0;
   const step=Math.max(1,Math.floor((end-start)/2048));
   for(let j=start;j<Math.min(end,length);j+=step)for(const channel of data){const v=channel[j];if(Number.isFinite(v)){sum+=v*v;n++;}}
   return n?Math.sqrt(sum/n):0;
  });
  const peak=Math.max(...levels);return levels.map(v=>peak>0?Math.round(5+27*Math.sqrt(v/peak)):5);
 }
 const queue=[];let running=0;
 function pump(){while(running<2&&queue.length){const job=queue.shift();if(job.cancelled())continue;running++;Promise.resolve().then(job.run).catch(()=>{}).finally(()=>{running--;pump();});}}
 const loaders=new WeakMap();
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for(const e of entries)if(e.isIntersecting){observer.unobserve(e.target);loaders.get(e.target)?.();}
 }):null;
 function player(url,blob=null){
  const wrap=create('div','pcm-player'),audio=create('audio'),play=create('button','pcm-play','▶'),seek=create('input','pcm-seek'),time=create('span','pcm-time','--:-- · Voice message'),status=create('span','pcm-audio-status');
  const controls=create('div','pcm-player-controls'),track=create('div','pcm-track'),wave=create('div','pcm-wave'),bars=create('div','pcm-bars');
  bars.setAttribute('aria-hidden','true');wave.dataset.waveform='pending';
  const columns=Array.from({length:BAR_COUNT},()=>{const bar=create('span','pcm-bar');bar.style.setProperty('--pcm-bar-height','5px');bars.append(bar);return bar;});
  audio.preload='none';audio.src=url;audio.hidden=true;play.type='button';play.setAttribute('aria-label','Play voice message');
  seek.type='range';seek.min='0';seek.max='1000';seek.value='0';seek.disabled=true;seek.setAttribute('aria-label','Playback position');
  let decodedDuration=0,disposed=false,queued=false,played=false;const controller=new AbortController();
  const duration=()=>Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:decodedDuration;
  const update=()=>{
   const total=duration(),current=Math.max(0,Number.isFinite(audio.currentTime)?audio.currentTime:0),ratio=total?Math.min(1,current/total):0;
   seek.disabled=!total;seek.value=String(Math.round(ratio*1000));seek.setAttribute('aria-valuetext',clock(current)+' of '+(total?clock(total):'unknown duration'));
   for(let i=0;i<columns.length;i++)columns[i].toggleAttribute('data-played',(i+.5)/columns.length<=ratio);
   time.textContent=(played&&!audio.ended?clock(current)+' / ':'')+(total?clock(total):'--:--')+' · Voice message';
  };
  async function analyze(){
   if(disposed||!wrap.isConnected)return;
   const Context=window.AudioContext||window.webkitAudioContext;
   if(!Context){wave.dataset.waveform='unavailable';audio.preload='metadata';return;}
   let context=null;
   try{
    let bytes;
    if(blob)bytes=await blob.arrayBuffer();
    else{const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal:controller.signal});if(!response.ok)throw Error('Audio unavailable');if(Number(response.headers.get('Content-Length'))>5242880)throw Error('Audio too large');bytes=await response.arrayBuffer();}
    if(disposed||bytes.byteLength>5242880)return;
    context=new Context();const decoded=await context.decodeAudioData(bytes);
    if(disposed||!wrap.isConnected)return;
    decodedDuration=Number.isFinite(decoded.duration)&&decoded.duration>0?decoded.duration:0;
    const levels=waveform(decoded);columns.forEach((bar,i)=>bar.style.setProperty('--pcm-bar-height',levels[i]+'px'));wave.dataset.waveform='ready';update();
   }catch(e){if(!disposed){wave.dataset.waveform='unavailable';wave.title='Waveform unavailable in this browser';audio.preload='metadata';}}
   finally{if(context)try{await context.close();}catch{}}
  }
  function load(){if(queued||disposed)return;queued=true;observer?.unobserve(wrap);queue.push({cancelled:()=>disposed,run:analyze});pump();}
  play.addEventListener('click',async()=>{try{load();if(audio.paused){for(const a of document.querySelectorAll('.pcm-player audio'))if(a!==audio)a.pause();if(audio.ended)audio.currentTime=0;await audio.play();}else audio.pause();}catch{if(!disposed){status.textContent='Playback unavailable in this browser.';wrap.querySelector('.pcm-open-audio')?.removeAttribute('hidden');}}});
  seek.addEventListener('input',()=>{const total=duration();if(total){try{audio.currentTime=Number(seek.value)/1000*total;}catch{}update();}});
  audio.addEventListener('play',()=>{played=true;play.textContent='Ⅱ';play.setAttribute('aria-label','Pause voice message');status.textContent='';update();});
  for(const ev of ['pause','ended'])audio.addEventListener(ev,()=>{play.textContent='▶';play.setAttribute('aria-label','Play voice message');update();});
  audio.addEventListener('waiting',()=>{if(!audio.paused)status.textContent='Loading voice…';});
  audio.addEventListener('playing',()=>{status.textContent='';});
  for(const ev of ['loadedmetadata','durationchange','timeupdate','seeking','seeked'])audio.addEventListener(ev,update);
  audio.addEventListener('error',()=>{if(!disposed){status.textContent='Voice playback unavailable in this browser.';wrap.querySelector('.pcm-open-audio')?.removeAttribute('hidden');}});
  wave.append(bars,seek);track.append(wave);controls.append(play,track);wrap.append(audio,controls,time,status);
  loaders.set(wrap,load);if(observer)observer.observe(wrap);else queueMicrotask(load);
  cleanups.set(wrap,()=>{if(disposed)return;disposed=true;observer?.unobserve(wrap);loaders.delete(wrap);controller.abort();audio.pause();audio.removeAttribute('src');audio.load();cleanups.delete(wrap);});
  return wrap;
 }
 function render(message,endpoint){
  if(!message.media||!/^[1-9]\d*$/.test(message.id))return null;
  const url=endpoint+'?mode=media&id='+encodeURIComponent(message.id);
  if(message.media.kind==='voice'){const wrap=player(url);const open=create('a','pcm-open-audio','Open audio');open.href=url;open.target='_blank';open.rel='noopener noreferrer';open.hidden=true;wrap.append(open);return wrap;}
  if(message.media.kind!=='image')return null;
  const link=create('a','pcm-image-link');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label','Open attached image in a new tab');
  const img=create('img','pcm-image');img.alt='Attached image';img.loading='lazy';img.decoding='async';if(message.media.width&&message.media.height){img.width=message.media.width;img.height=message.media.height;}img.src=url;
  img.addEventListener('error',()=>{img.hidden=true;link.textContent='Image unavailable';});link.append(img);return link;
 }
 function composer(form){
  const q=s=>form.querySelector(s),preview=q('[data-pcm-preview]'),content=q('[data-pcm-content]'),recording=q('[data-pcm-recording]'),status=q('[data-pcm-status]'),input=q('[data-pcm-file]'),image=q('[data-pcm-image]'),mic=q('[data-pcm-mic]'),stop=q('[data-pcm-stop]'),cancel=q('[data-pcm-cancel]');
  let attachment=null,url=null,stream=null,recorder=null,timer=0,epoch=0,started=0,locked=false,requesting=false;
  const text=s=>status.textContent=s||'';
  const textarea=form.elements.body,submit=form.querySelector('[type=submit]');
  let composing=false,lastWidth=-1,lastValue=null;
  function resize(){
   if(!textarea.getClientRects().length)return;
   if(lastWidth===textarea.clientWidth&&lastValue===textarea.value)return;
   lastWidth=textarea.clientWidth;lastValue=textarea.value;
   textarea.style.height='48px';
   const border=textarea.offsetHeight-textarea.clientHeight;
   textarea.style.height=Math.max(48,Math.min(120,textarea.scrollHeight+border))+'px';
  }
  textarea.addEventListener('input',resize);
  textarea.addEventListener('compositionstart',()=>{composing=true;});
  textarea.addEventListener('compositionend',()=>{composing=false;});
  textarea.addEventListener('keydown',e=>{
   if(e.key!=='Enter'||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||composing||e.keyCode===229)return;
   e.preventDefault();
   if(e.repeat||locked||requesting||recorder||submit.disabled||(!textarea.value.trim()&&!attachment))return;
   form.requestSubmit(submit);
  });
  form.addEventListener('reset',()=>{lastValue=null;queueMicrotask(resize);});

  function sync(){image.disabled=locked||requesting||!!recorder;mic.disabled=locked||requesting||!!recorder;stop.disabled=locked;cancel.disabled=locked;const submit=form.querySelector('[type=submit]');if(submit)submit.disabled=locked||requesting||!!recorder;q('[data-pcm-remove]').disabled=locked;}
  function clearPreview(){disposeAudio(content);content.replaceChildren();if(url)URL.revokeObjectURL(url);url=null;attachment=null;preview.hidden=true;input.value='';}
  function setFile(blob,kind){
   clearPreview();attachment={blob,kind};url=URL.createObjectURL(blob);
   if(kind==='image'){const img=create('img','pcm-preview-image');img.src=url;img.alt='Image preview';content.append(img,create('span','pcm-preview-label','Image · '+(blob.size/1048576).toFixed(1)+' MB'));}
   else content.append(player(url,blob));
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
  return {get:()=>attachment,recording:()=>!!recorder||requesting,reset,resize,lock:v=>{locked=v;sync();},pause:()=>stopAudio(form),suspend:()=>{if(recorder||requesting)reset();else stopAudio(form);}};
 }
 function payload(data,attachment,csrf){
  const form=new FormData();for(const [key,value] of Object.entries({...data,action:'send_media',kind:attachment.kind,...(csrf?{csrf}:{})}))form.append(key,String(value));
  form.append('attachment',attachment.blob,attachment.kind==='image'?'image':'voice');return form;
 }
 function receipt(n,m,own,cls){
  n.toggleAttribute('data-incoming-unread',m.sender===own&&!m.read);
  const tick=n.querySelector('.'+cls);if(tick){tick.textContent=m.read?'✓✓':'✓';tick.dataset.read=String(m.read);tick.title=m.read?'Seen':'Sent';tick.setAttribute('aria-label',tick.title);}
 }
 window.PPChatMedia={composer,payload,render,receipt,stopAudio,disposeAudio,waveform};
})();
