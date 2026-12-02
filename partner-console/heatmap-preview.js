/* Same landing components; only this authenticated frame receives the read-only preview controller. */
(()=>{
 const html=document.documentElement;if(html.dataset.heatmapPreview!=='1')return;
 const section=html.dataset.previewSection,state=html.dataset.previewState;
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const q=(s,r=document)=>r.querySelector(s);
 const NS='http://www.w3.org/2000/svg';
 let target,layer,shape,warning='',range=null,locked=false,stateMatches=true,lastPoints=[],mode='click',alpha=.8,show=true;
 const physical=section==='hero-experience'?'hero-experience':section;
 const shared=['hero-intro','work-section','hero-experience'].includes(section);
 // Block actual input/navigation, not the controlled synthetic actions used to set component state.
 for(const type of ['click','auxclick','submit','dragstart'])document.addEventListener(type,e=>{if(e.isTrusted||type==='submit'||e.target.closest?.('a')){e.preventDefault();e.stopImmediatePropagation();}},true);
 document.addEventListener('keydown',e=>{if(!['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();}},true);
 document.addEventListener('play',e=>{if(e.target instanceof HTMLMediaElement)e.target.pause();},true);
 function rect(){
  if(shared&&window.__PP_HERO__?.motion)return q('#hero-stage').getBoundingClientRect();
  const r=target.getBoundingClientRect();
  if(section==='site-header'&&state==='menu-open'){
   const n=q('#site-nav')?.getBoundingClientRect();if(n&&n.width&&n.height){const left=Math.min(r.left,n.left),top=Math.min(r.top,n.top),right=Math.max(r.right,n.right),bottom=Math.max(r.bottom,n.bottom);return {left,top,right,bottom,width:right-left,height:bottom-top};}
  }
  return r;
 }
 const click=(s,root=target)=>{const el=q(s,root);if(el&&!el.disabled){el.click();return true;}return false;};
 function node(name,attrs={}){const n=document.createElementNS(NS,name);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;}
 function pointFor(p,r){
  const api=window.PPHeatmapAnchors;
  const valid=v=>v!==null&&v!==undefined&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=1;
  const position=(el,x,y,kind)=>{const a=el.getBoundingClientRect();return {x:a.left-r.left+a.width*x,y:a.top-r.top+a.height*y,kind};};
  // A stable target survives responsive reflow more reliably than a matching outer box.
  if(p.anchor){const el=api?.locate(target,p.anchor);if(el&&valid(p.ax)&&valid(p.ay))return position(el,Number(p.ax),Number(p.ay),'element');}
  if(!stateMatches)return null;
  if(valid(p.x)&&valid(p.y)){
   const exactGeometry=p.gkey&&p.gkey===api?.geometry(target,target.getBoundingClientRect());
   return {x:r.width*Number(p.x),y:r.height*Number(p.y),kind:exactGeometry?'geometry':'relative'};
  }
  // Historical controls without coordinates: only a unique visible semantic target can
  // be shown, at its center. Never pretend this was the actual click coordinate.
  const control={
   'hero-project-cta':['hero-cta'],'hero-explore-work':['hero-explore'],'hero-scroll-explore':['hero-scroll'],'hero-video-toggle':['hero-video'],
   'work-card-1':['work-project-1'],'work-card-2':['work-project-2'],'work-card-3':['work-project-3'],'work-card-4':['work-project-4'],'work-card-5':['work-project-5'],
   'header-menu':['header-menu-button'],'header-theme':['header-toggle'],'header-brand':['header-logo'],'header-contact':['header-contact-desktop','header-contact-menu'],'header-home':['header-home-link'],'header-work':['header-work-link'],'header-website':['header-main-site'],
   'inquiry-continue':['ph-next'],'inquiry-back':['ph-back'],'inquiry-edit':['ph-edit'],'inquiry-send':['ph-send'],'inquiry-review':['ph-review'],'inquiry-received':['ph-receipt']
  }[p.target_id]||[];
  const found=control.map(id=>api?.locate(target,id)).filter(Boolean);
  return found.length===1?position(found[0],.5,.5,'center'):null;
 }
 function draw(){
  const r=rect();if(!r.width||!r.height)return {mapped:0,element:0,relative:0,geometry:0,center:0};
  Object.assign(layer.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',opacity:String(show?alpha:0)});
  shape.setAttribute('viewBox','0 0 '+r.width+' '+r.height);shape.replaceChildren();
  const counts={mapped:0,element:0,relative:0,geometry:0,center:0};
  if(mode==='scroll'||mode==='engagement')return counts;
  const cells=new Map();
  for(const p of lastPoints){const n=Number(p.n),v=pointFor(p,r);if(!v||!Number.isFinite(n)||n<=0||v.x<0||v.y<0||v.x>r.width||v.y>r.height)continue;
   counts.mapped+=n;counts[v.kind]+=n;
   const key=Math.round(v.x/Math.max(1,r.width*.01))+':'+Math.round(v.y/Math.max(1,r.height*.01));
   const prev=cells.get(key)||{x:0,y:0,n:0};prev.x+=v.x*n;prev.y+=v.y*n;prev.n+=n;cells.set(key,prev);
  }
  const peak=Math.max(1,...Array.from(cells.values(),p=>p.n)),radius=Math.max(12,Math.min(70,Math.min(r.width,r.height)*.065));
  const colors=['#3278ff','#28cfff','#36df9c','#f0e64b','#ff9b38','#ff3426'];
  const defs=node('defs');for(let i=0;i<6;i++){const g=node('radialGradient',{id:'pp-hm-'+i});for(const [offset,c,opacity] of [[0,colors[i],.98],[.25,colors[i],.9],[.5,colors[Math.max(0,i-1)],.72],[.75,colors[Math.max(0,i-3)],.36],[1,colors[0],0]])g.append(node('stop',{offset,'stop-color':c,'stop-opacity':opacity}));defs.append(g);}shape.append(defs);
  for(const p of [...cells.values()].sort((a,b)=>a.n-b.n)){const level=Math.min(5,Math.max(0,Math.ceil(Math.sqrt(p.n/peak)*6)-1));shape.append(node('circle',{cx:p.x/p.n,cy:p.y/p.n,r:radius,fill:'url(#pp-hm-'+level+')'}));}
  return counts;
 }
 function clampScroll(){
  if(!range||locked)return;
  const y=Math.min(range.max,Math.max(range.min,scrollY));
  if(Math.abs(y-scrollY)>1){window.scrollTo(0,y);return;}
  if(layer){const r=rect();layer.style.left=r.left+'px';layer.style.top=r.top+'px';}
 }
 async function prepare(){
  for(let i=0;i<100&&!window.__PP_HERO__;i++)await sleep(80);
  if(!window.__PP_HERO__)throw Error('Landing controller unavailable');
  if(document.readyState!=='complete')await Promise.race([new Promise(r=>window.addEventListener('load',r,{once:true})),sleep(6000)]);
  await Promise.race([document.fonts.ready,sleep(3000)]);
  window.__PP_BOOT_SCROLL__?.release();
  target=document.getElementById(physical);if(!target)throw Error('Section unavailable');
  const h=window.__PP_HERO__;
  if(section==='site-header'){
   window.scrollTo(0,0);h.render();
   if(state==='menu-open'){const b=q('.menu-toggle',target);if(b&&b.getBoundingClientRect().width) b.click();else {warning='This menu state is not visible at the selected device width.';stateMatches=false;}}
  }else if(shared&&h.motion){
   const p=section==='work-section'?1:state==='default'?0:Number(state.slice(1))/10;
   h.stageScroll?.cancel();
   window.scrollTo({top:scrollY+h.track.getBoundingClientRect().top+h.distance*p,behavior:'instant'});h.render();
   if(section==='work-section'&&state!=='p10')warning='Final gallery shown; transition clicks are mapped to their controls.';
  }else{
   if(section==='why-partner'&&state!=='default'){click('[data-wp-tab="'+state+'"]');if(target.dataset.wpActive!==state){warning='The selected service state could not be restored.';stateMatches=false;}}
   if(section==='how-we-work'&&/^a[1-4]$/.test(state))click('[data-hww-go="'+(Number(state[1])-1)+'"]');
   if(section==='testimonials'&&/^r[0-7]-s[124]$/.test(state)){
    const wanted=Number(state[1]);for(let i=0;i<8;i++){const start=Number(target.dataset.analyticsPage?.[1]);if(!Number.isFinite(start)||start>=wanted||!click('[data-ts-next]'))break;}
    if(target.dataset.analyticsPage!==state){warning='Review pagination differs at this device width.';stateMatches=false;}
   }
   if(section==='faq'&&/^g[0-3]-q(?:[0-2]|none)$/.test(state)){
    const g=state[1],question=state.slice(4);click('[data-group="'+g+'"]');
    const selected=q('[data-set="'+g+'"] [data-question][aria-expanded="true"]',target);
    if(question==='none'){selected?.click();}else {const b=q('[data-set="'+g+'"] [data-question="'+question+'"]',target);if(b&&b.getAttribute('aria-expanded')!=='true')b.click();}
    const actual=q('[data-set="'+g+'"] [data-question][aria-expanded="true"]',target)?.dataset.question??'none';if(actual!==question){warning='The selected FAQ state is unavailable at this device width.';stateMatches=false;}
   }
   if(section==='project-handoff'){for(let i=0;i<30&&!window.ppPreviewInquiryStep;i++)await sleep(80);if(!window.ppPreviewInquiryStep)throw Error('Inquiry preview controller unavailable');window.ppPreviewInquiryStep(Number(state.slice(4))||1);}
   await sleep(300);
   if(section==='how-we-work'&&/^a[1-4]$/.test(state)&&target.querySelector('[data-hww-go][aria-current="step"]')?.dataset.hwwGo!==String(Number(state[1])-1)){warning='This process stage differs at the selected device width.';stateMatches=false;}
   // Make lazy images load without changing section markup or dimensions.
   for(const img of target.querySelectorAll('img[loading=lazy]'))img.loading='eager';
   await Promise.race([Promise.allSettled([...target.querySelectorAll('img')].map(img=>img.decode?.())),sleep(5000)]);
   const spacer=document.createElement('div');spacer.style.height=innerHeight+'px';spacer.setAttribute('aria-hidden','true');document.body.append(spacer);
   const a=target.getBoundingClientRect(),start=scrollY+a.top;
   window.scrollTo({top:start,behavior:'instant'});
  }
  await sleep(400);for(const el of document.querySelectorAll('input,textarea,select,button,a,[contenteditable]')){el.tabIndex=-1;if(el.matches('input,textarea'))el.readOnly=true;}
  document.addEventListener('pointerdown',e=>{if(e.target.closest?.('input,textarea,select,button,a,[contenteditable]'))e.preventDefault();},true);
  if(section!=='site-header')html.setAttribute('data-hm-hide-header','');
  const r=rect();if(!r.width||!r.height)throw Error('Section has no measurable geometry');
  locked=section==='site-header'||(shared&&h.motion);
  const start=scrollY+r.top;range={min:Math.max(0,start),max:Math.max(0,start+Math.max(0,r.height-innerHeight))};
  if(locked){html.setAttribute('data-hm-lock','');h.stageScroll?.cancel();const pin=scrollY;addEventListener('scroll',()=>{if(Math.abs(scrollY-pin)>1)scrollTo(0,pin);},{passive:true});}
  layer=document.createElement('div');layer.id='pp-hm-live-layer';shape=node('svg',{preserveAspectRatio:'none','aria-hidden':'true'});layer.append(shape);document.body.append(layer);
  addEventListener('scroll',clampScroll,{passive:true});
  const cropTop=Math.max(0,r.top), cropHeight=Math.min(innerHeight-cropTop,r.height);
  return {width:innerWidth,height:innerHeight,cropTop,cropHeight:Math.max(1,cropHeight),warning};
 }
 const ready=prepare();ready.catch(()=>{});
 // No requests, persistence, navigation or public analytics from this API.
 window.PPHeatmapPreview={ready,render(points,kind,opacity,visible){lastPoints=Array.isArray(points)?points:[];mode=kind;alpha=opacity;show=visible;return draw();}};
})();
