import { animateKineticUnit } from './kinetic-text.js';

export function initProjectHandoff(){
const html=document.documentElement, root=document.querySelector('#project-handoff');
if(!root||root.hasAttribute('data-ph-ready'))return;
const q=s=>root.querySelector(s),qa=s=>[...root.querySelectorAll(s)];
const art=q('#pp-ph-art'),inquiry=q('#pp-ph-inquiry'),form=q('#pp-ph-project-form'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
if(!art||!inquiry||!form)return;
let requestKey='',lastPayload='',sending=false,received=false;
const receiptDialog=q('#pp-ph-success-dialog'),receiptButton=q('#pp-ph-view-receipt');
let receiptReference='',outsideDown=false;
let current=1,chosen=new Set(),artVisible=false,sectionVisible=false,entered=false,entranceComplete=false,cycleTimer=0,animations=[];
const motion=()=>html.dataset.motion!=='off'&&!reduced.matches;
for(const button of qa('[data-clear-select]')){
  const select=form.elements.namedItem(button.dataset.clearSelect);
  if(!select)continue;
  const sync=()=>{button.hidden=!select.value;select.classList.toggle('is-placeholder',!select.value);};
  select.addEventListener('change',sync);
  button.addEventListener('click',()=>{select.selectedIndex=0;sync();select.focus({preventScroll:true});select.dispatchEvent(new Event('change',{bubbles:true}));});
  form.addEventListener('reset',()=>queueMicrotask(sync));sync();
}
const canRun=()=>entered&&entranceComplete&&sectionVisible&&artVisible&&!document.hidden&&motion()&&current===1;
const descriptions={Print:['Print in motion','Watch the wide-format printer feed a graphic sheet, then highlight the sign finish.','print',1],Fabrication:['Layer assembly','See the individual signage layers and their assembly.','fabrication',1],Installation:['Final alignment','See how the sign aligns with the finished space.','installation',2]};function phase(i){qa('[data-phase]').forEach((el,j)=>el.dataset.active=String(i===j));}function cycle(i=0){if(!art.hasAttribute('data-running')||!canRun())return;phase(i);cycleTimer=setTimeout(()=>cycle((i+1)%3),[1050,2550,2400][i]);}function stopArt(){clearTimeout(cycleTimer);art.removeAttribute('data-running');art.removeAttribute('data-pulse');}function activeService(){return [...chosen].filter(x=>descriptions[x]).at(-1);}function updateArt(replay=true){stopArt();const info=descriptions[activeService()];if(info){art.dataset.focus=info[2];q('#pp-ph-art-context-title').textContent=info[0];q('#pp-ph-art-context-copy').textContent=info[1];phase(info[3]);if(replay&&canRun()){void art.offsetWidth;art.setAttribute('data-pulse','');}}else{delete art.dataset.focus;q('#pp-ph-art-context-title').textContent='From drawing to reality';q('#pp-ph-art-context-copy').textContent=chosen.has('Not sure yet')?'Explore the complete process, from concept to installation.':'Choose a service to explore its role in the finished project.';phase(2);if(replay&&canRun()){void art.offsetWidth;art.setAttribute('data-running','');cycle();}}}// The shared WAAPI primitive preserves original text nodes and SVG geometry.
function finishEntrance(){
  root.removeAttribute('data-ph-pending');
  for(const a of animations)a.cancel();
  animations=[];entered=true;entranceComplete=true;
}
function startEntrance(){
  if(entered)return;
  entered=true;root.removeAttribute('data-ph-pending');
  if(!motion()||document.hidden||!Element.prototype.animate){entranceComplete=true;updateArt();return;}
  const targets=[
    [q('.pp-ph-handoff-panel'),0,500,12], [q('.pp-ph-eyebrow'),70,380,7],
    ...qa('.pp-ph-intro h2 > span').map((el,i)=>[el,125+i*120,570,19]),
    [q('.pp-ph-lead'),280,420,9],[inquiry,250,450,10],
    [q('.pp-ph-steps'),320,350,7],[q('[data-step="1"] .pp-ph-step-title'),350,390,8],
    [q('[data-step="1"] .pp-ph-help'),410,360,7],
    ...qa('.pp-ph-service').map((el,i)=>[el,425+i*65,420,10]),
    [q('.pp-ph-selection-line'),600,320,7],[q('[data-step="1"] .pp-ph-form-actions'),625,360,8],
    [q('[data-step="1"] .pp-ph-demo-note'),675,320,6],[q('.pp-ph-actions'),700,360,7],
    [q('.pp-ph-stage'),220,650,12],[q('.pp-ph-art-meta'),330,390,8],
    [q('.pp-ph-art-frame > svg'),350,550,10],[q('.pp-ph-art figcaption'),500,420,7],[q('.pp-ph-art-context'),570,420,8]
  ];
  try{
    animations=targets.filter(([el])=>el&&!el.hidden).map(([el,delay,duration,distance])=>animateKineticUnit(el,{duration:Math.min(duration,400),distance:Math.min(distance,12)},'simple',undefined,Math.round(delay*.38)));
    Promise.allSettled(animations.map(a=>a.finished)).then(()=>{if(!entranceComplete){finishEntrance();updateArt();}});
  }catch{finishEntrance();updateArt();}
}
function setStep(step,focus=true){current=step;root.dataset.stepCurrent=String(step);qa('[data-step]').forEach(el=>el.hidden=Number(el.dataset.step)!==step);qa('[data-track]').forEach(el=>{const active=Number(el.dataset.track)<=Math.min(step,2);el.dataset.active=String(active);if(Number(el.dataset.track)===Math.min(step,2))el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');});inquiry.removeAttribute('data-enter');void inquiry.offsetWidth;if(focus&&entered&&motion())inquiry.setAttribute('data-enter','');if(step===2)renderChips();updateArt(step===1);if(focus){const title=q(`[data-step="${step}"] .pp-ph-step-title`);title.focus({preventScroll:true});const rect=title.getBoundingClientRect();if(rect.bottom>innerHeight||rect.top<0)title.scrollIntoView({block:'nearest',behavior:'instant'});}if(html.dataset.heatmapPreview!=='1')window.PPInquiryAnalytics?.step(step);}function renderServices(){qa('[data-service]').forEach(el=>el.setAttribute('aria-pressed',String(chosen.has(el.dataset.service))));const f=q('#pp-ph-selection-feedback');f.toggleAttribute('data-selected',!!chosen.size);const latest=activeService();f.textContent=chosen.has('Not sure yet')?'Not sure yet · Explore the full process.':chosen.size?`${chosen.size} service${chosen.size>1?'s':''} selected · ${latest} highlighted in illustration.`:'No services selected · You can still continue.';updateArt();}function renderChips(){const box=q('#pp-ph-chips');box.replaceChildren();for(const item of chosen){const chip=document.createElement('span');chip.className='pp-ph-chip';chip.textContent=item;box.append(chip);}box.hidden=!chosen.size;}function validate(){let first=null;for(const id of ['brief','name','email']){const el=q('#pp-ph-'+id);const ok=!!el.value.trim()&&el.checkValidity();el.setAttribute('aria-invalid',String(!ok));q('#pp-ph-'+id+'-error').hidden=ok;if(!ok&&!first)first=el;}if(first){first.focus();return false;}return true;}function summary(){const entries=[['Services',[...chosen].join(', ')],['Project stage',form.elements.stage.value],['Project brief',form.elements.brief.value.trim()],['Name',form.elements.name.value.trim()],['Company',form.elements.company.value.trim()],['Email',form.elements.email.value.trim()],['Phone',form.elements.phone.value.trim()],['Timeline',form.elements.timeline.value]];const box=q('#pp-ph-summary');box.replaceChildren();for(const [label,value] of entries){const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value||'Not specified';row.append(dt,dd);box.append(row);}
  q('#pp-ph-send-status').textContent='Nothing has been sent yet.';
}
function captureInquirySource(){
  const params=new URLSearchParams(location.search);
  let host='';
  try{const url=new URL(document.referrer);if(/^https?:$/.test(url.protocol)&&url.origin!==location.origin)host=url.hostname;}catch{}
  return {source:(params.get('utm_source')||'').slice(0,64),medium:(params.get('utm_medium')||'').slice(0,64),host:host.slice(0,253)};
}
const inquirySource=captureInquirySource();
let copyTimer=0,copyEpoch=0;
function clearCopyToast(){copyEpoch++;clearTimeout(copyTimer);const toast=q('#pp-ph-copy-toast');toast.textContent='';toast.removeAttribute('data-visible');}
async function copyReference(){
  if(!receiptReference||!receiptDialog?.open)return;
  const epoch=++copyEpoch;
  let copied=false;
  try{await navigator.clipboard.writeText(receiptReference);copied=true;}catch{
    if(epoch!==copyEpoch||!receiptDialog.open)return;
    const field=document.createElement('textarea');field.value=receiptReference;field.readOnly=true;field.className='pp-ph-copy-fallback';receiptDialog.append(field);
    try{field.select();copied=document.execCommand('copy');}catch{}finally{field.remove();}
    if(receiptDialog.open)q('#pp-ph-copy-reference').focus({preventScroll:true});
  }
  if(epoch!==copyEpoch||!receiptDialog.open)return;
  const toast=q('#pp-ph-copy-toast');clearTimeout(copyTimer);toast.textContent=copied?'Reference copied.':'Could not copy. Select the reference to copy manually.';toast.setAttribute('data-visible','');
  copyTimer=setTimeout(()=>{toast.removeAttribute('data-visible');toast.textContent='';},2600);
}
function payload(){
  const data={services:[...chosen].sort(),attribution:inquirySource};
  for(const key of ['stage','brief','name','company','email','phone','timeline'])data[key]=form.elements.namedItem(key).value.trim();
  return data;
}
function openReceipt(){
  if(!receiptReference||!receiptDialog?.showModal||receiptDialog.open)return;
  q('#pp-ph-modal-reference').textContent=receiptReference;
  try{
    receiptDialog.showModal();
    q('#pp-ph-success-title').focus({preventScroll:true});
  }catch{ /* The inline receipt remains usable if native dialog is unavailable. */ }
}
function closeReceipt(){if(receiptDialog?.open)receiptDialog.close();}
if(receiptDialog?.showModal){
  receiptButton.hidden=false;
  receiptButton.addEventListener('click',openReceipt);
  q('#pp-ph-copy-reference').addEventListener('click',copyReference);
  q('#pp-ph-success-close').addEventListener('click',closeReceipt);
  q('#pp-ph-success-done').addEventListener('click',closeReceipt);
  receiptDialog.addEventListener('pointerdown',e=>{outsideDown=e.target===receiptDialog;});
  receiptDialog.addEventListener('click',e=>{if(outsideDown&&e.target===receiptDialog)closeReceipt();outsideDown=false;});
  receiptDialog.addEventListener('cancel',e=>{e.preventDefault();closeReceipt();});
  receiptDialog.addEventListener('close',()=>{clearCopyToast();outsideDown=false;if(current===4)receiptButton.focus({preventScroll:true});});
}
async function sendInquiry(){
if(html.dataset.heatmapPreview==='1')return;
  if(sending||received||current!==3)return;
  const status=q('#pp-ph-send-status'),button=q('#pp-ph-send'),edit=q('#pp-ph-edit');
  let data,serialized;
  try{data=payload();serialized=JSON.stringify(data);}catch{status.textContent='Unable to read your details. Please reload the page or email us directly.';return;}
  if(!requestKey||lastPayload!==serialized){
    if(!globalThis.crypto?.getRandomValues){status.textContent='Secure submission is unavailable. Please email us directly.';return;}
    requestKey=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    lastPayload=serialized;
  }
  const analyticsContext=window.PPInquiryAnalytics?.context();
  sending=true;button.disabled=true;edit.disabled=true;status.textContent='Sending your inquiry…';inquiry.setAttribute('aria-busy','true');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
    const response=await fetch(form.getAttribute('action'),{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({...data,request_key:requestKey,...(analyticsContext?{analytics_context:analyticsContext}:{})}),signal:controller.signal});
    let result;
    try{result=await response.json();}catch{status.textContent='Unable to confirm receipt (HTTP '+response.status+'). Please retry with the same details.';return;}
    if(!response.ok||result?.ok!==true||!/^PP-(?:[0-9A-HJKMNP-TV-Z]{8}|[A-F0-9]{20})$/.test(result?.reference||'')){
      status.textContent=(typeof result?.error==='string'?result.error:'Unable to confirm receipt. Please retry.')+(/^[a-f0-9]{12}$/.test(result?.error_id||'')?' · Error ID: '+result.error_id:'');
      return;
    }
    received=true;receiptReference=result.reference;
  }catch{status.textContent='Unable to confirm receipt. Retry with the same details or email us directly.';}
  finally{clearTimeout(timer);sending=false;button.disabled=false;edit.disabled=false;inquiry.removeAttribute('aria-busy');}
  if(received){
    // A presentation failure must never change an already confirmed database result.
    q('#pp-ph-reference').textContent=receiptReference;
    form.reset();chosen.clear();renderServices();q('#pp-ph-summary').replaceChildren();q('#pp-ph-chips').replaceChildren();setStep(4);
    openReceipt();
  }
}q('#pp-ph-continue').addEventListener('click',()=>setStep(2));q('#pp-ph-back').addEventListener('click',()=>setStep(1));q('#pp-ph-edit').addEventListener('click',()=>{if(!sending)setStep(2);});q('#pp-ph-send').addEventListener('click',sendInquiry);q('#pp-ph-new').addEventListener('click',()=>{requestKey='';lastPayload='';received=false;receiptReference='';q('#pp-ph-reference').textContent='';q('#pp-ph-modal-reference').textContent='';setStep(1);});qa('[data-service]').forEach(el=>el.addEventListener('click',()=>{const name=el.dataset.service;if(chosen.has(name))chosen.delete(name);else if(name==='Not sure yet'){chosen.clear();chosen.add(name);}else{chosen.delete('Not sure yet');chosen.add(name);}renderServices();}));form.addEventListener('submit',e=>{e.preventDefault();if(current===2&&validate()){summary();setStep(3);}});for(const id of ['brief','name','email'])q('#pp-ph-'+id).addEventListener('input',()=>{const el=q('#pp-ph-'+id);if(el.value.trim()&&el.checkValidity()){el.removeAttribute('aria-invalid');q('#pp-ph-'+id+'-error').hidden=true;}});q('#pp-ph-view-art').addEventListener('click',()=>{art.focus({preventScroll:true});art.scrollIntoView({block:'nearest',behavior:motion()?'smooth':'instant'});});// Stop whenever either the section or the artwork leaves the viewport.
function syncVisibility(){if(sectionVisible&&!entered)startEntrance();if(!canRun())stopArt();else if(!art.hasAttribute('data-running')&&!art.hasAttribute('data-pulse'))updateArt();}
if('IntersectionObserver' in window){
  if(motion()&&root.getBoundingClientRect().top>=innerHeight)root.setAttribute('data-ph-pending','');
  new IntersectionObserver(([entry])=>{sectionVisible=entry.isIntersecting&&entry.intersectionRatio>0;syncVisibility();},{threshold:[0,.001]}).observe(root);
  new IntersectionObserver(([entry])=>{artVisible=entry.isIntersecting&&entry.intersectionRatio>=.12;syncVisibility();},{threshold:[0,.12]}).observe(art);
}else{finishEntrance();} // Static, usable fallback.
function syncPreference(){if(!motion()||document.hidden){finishEntrance();stopArt();}else syncVisibility();}
document.addEventListener('visibilitychange',syncPreference);
document.addEventListener('pp-motion-change',syncPreference);
reduced.addEventListener?.('change',syncPreference);
root.addEventListener('focusin',()=>{if(!entranceComplete){finishEntrance();syncVisibility();}});
form.hidden=false;q('.pp-ph-steps').hidden=false;root.setAttribute('data-ph-ready','');
setStep(1,false);q('button[type="submit"]').disabled=false;
if(html.dataset.heatmapPreview==='1')window.ppPreviewInquiryStep=step=>{if(step>=1&&step<=4){if(step===4){q('#pp-ph-reference').textContent='PREVIEW';}setStep(step,false);}};

}
if(typeof document!=='undefined')initProjectHandoff();
