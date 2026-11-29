// Phase 02.6: project-specific adaptation of the supplied Mistquay particle
// approach (sample text ink once, directional dissolve/reassembly). Native DOM
// remains the resting face; one transparent canvas exists only during motion.
export const MATERIAL_FRAMES = Object.freeze([
  Object.freeze(['Design.', 'Build.', 'Together.']),
  Object.freeze(['Imagine.', 'Create.', 'Without limits.']),
  Object.freeze(['Inspire.', 'Deliver.', 'With precision.'])
]);
export const MATERIAL_TIMING = Object.freeze({hold:4000, dissolve:650, assemble:700, maxTransitions:Infinity});
const clamp = x => Math.max(0,Math.min(1,x));
export function nextMaterialFrame(index) { return (index+1)%MATERIAL_FRAMES.length; }
export function particlePhase(u,t,order) {
  const offset=order==='left'?u:order==='right'?1-u:Math.abs(u-.5)*2;
  const p=clamp((t-.25*offset)/.75);
  return p*p*(3-2*p);
}
export function initMaterialTypography(section, timing=MATERIAL_TIMING) {
  const title=section.querySelector('.bd-title');
  const composition=section.querySelector('.bd-composition');
  const nodes=[...section.querySelectorAll('.bd-design,.bd-build,.bd-together')];
  if (!title || !composition || nodes.length!==3 || !window.IntersectionObserver || !window.ResizeObserver) return;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)'), forced=matchMedia('(forced-colors: active)');
  if (reduce.matches || forced.matches) return;
  const sample=document.createElement('canvas');
  const ink=sample.getContext('2d',{willReadFrequently:true});
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
  if (!ink || !ctx) return;
  canvas.className='bd-mist-canvas';canvas.setAttribute('aria-hidden','true');
  let index=0, transitions=0, timer=0, raf=0, visible=false, stopped=false, prepared=false, running=false;
  let layers=[], originals=[], alts=[], gate, resize;
  const state=s=>{composition.dataset.materialState=s;};
  state('waiting');
  function clearMotion(){clearTimeout(timer);timer=0;cancelAnimationFrame(raf);raf=0;running=false;canvas.remove();canvas.width=canvas.height=1;sample.width=sample.height=1;layers=[];}
  function show(n,commit=true){
    if(commit)index=n;
    if(!prepared)return;
    for(let i=0;i<nodes.length;i++){
      const original=originals[i], alt=alts[i];
      original.style.visibility=n===0?'':'hidden';original.style.opacity='';alt.style.visibility='';alt.style.opacity='';
      alt.hidden=n===0; alt.textContent=MATERIAL_FRAMES[n][i];
      if(n!==0)fit(alt,nodes[i],i);
    }
    if(commit)composition.dataset.materialFrame=String(n);
  }
  function finish(){
    stopped=true;clearMotion();gate?.disconnect();resize?.disconnect();observer.disconnect();
    show(0);if(prepared){nodes.forEach((n,i)=>{alts[i].remove();originals[i].replaceWith(...originals[i].childNodes);});prepared=false;}
    state('done');
    document.removeEventListener('visibilitychange',sync);reduce.removeEventListener?.('change',preference);forced.removeEventListener?.('change',preference);
    document.removeEventListener('pp-motion-change',sync);document.removeEventListener('pp-theme-change',recolour);
  }
  function fit(alt,host,i){
    const style=getComputedStyle(host), nominal=parseFloat(style.fontSize);
    // Side words use their original footprint; the glass can use its safe central area.
    const max=host.getBoundingClientRect().width;
    alt.style.fontSize=nominal+'px';
    const width=alt.getBoundingClientRect().width;
    if(width>max && max>0)alt.style.fontSize=(nominal*max/width*.99)+'px';
  }
  function prepare(){
    if(prepared)return;
    nodes.forEach((node,i)=>{
      const original=document.createElement('span');original.className='bd-mist-original';original.append(...node.childNodes);node.append(original);
      const alt=document.createElement('span');alt.className='bd-mist-alt';alt.dataset.align=['left','right','center'][i];alt.setAttribute('aria-hidden','true');alt.hidden=true;node.append(alt);
      originals.push(original);alts.push(alt);
    });
    prepared=true;show(0);
  }
  function ready(){return nodes.every(n=>!n.classList.contains('kt-pending')&&!n.classList.contains('kt-active')) && !section.querySelector('.bd-glass-row[data-reveal-state="pending"],.bd-glass-row[data-reveal-state="active"]');}
  function canRun(){return visible&&!document.hidden&&!reduce.matches&&!forced.matches&&!stopped&&document.documentElement.dataset.motion!=='off';}
  function schedule(){
    if(!canRun()||timer||running||!ready())return;
    if(!prepared)prepare();
    state('hold');timer=setTimeout(()=>{timer=0;if(canRun())transition();},timing.hold);
  }
  // Rasterize the actual native face at its final position, retaining alignment,
  // font, tracking and color. Sample points only at transition boundaries.
  function capture(n){
    show(n,false);
    const base=composition.getBoundingClientRect();
    return nodes.map((host,i)=>{
      const el=n===0?originals[i]:alts[i], range=document.createRange();range.selectNodeContents(el);
      const box=range.getBoundingClientRect(), style=getComputedStyle(el), size=parseFloat(style.fontSize);
      const text=el.textContent.toUpperCase();
      const width=Math.ceil(box.width+12), height=Math.ceil(box.height+12);
      sample.width=Math.max(1,width);sample.height=Math.max(1,height);
      ink.font=`${style.fontWeight} ${size}px ${style.fontFamily}`;ink.fillStyle=style.color;ink.textAlign='left';ink.textBaseline='alphabetic';
      const tracking=parseFloat(style.letterSpacing)||0;
      const metrics=ink.measureText(text), ascent=metrics.fontBoundingBoxAscent??size*.8, descent=metrics.fontBoundingBoxDescent??size*.2;
      const y=6+(box.height-ascent-descent)/2+ascent;
      if('letterSpacing' in ink){ink.letterSpacing=tracking+'px';ink.fillText(text,6,y);}
      else {let x=6;for(const char of text){ink.fillText(char,x,y);x+=ink.measureText(char).width+tracking;}}
      const pixels=ink.getImageData(0,0,sample.width,sample.height).data;
      const step=Math.max(1.6,Math.sqrt(width*height/4000));const points=[];
      for(let py=step/2;py<height;py+=step)for(let px=step/2;px<width;px+=step){
        const alpha=pixels[(Math.floor(py)*width+Math.floor(px))*4+3]/255;if(alpha<.10)continue;
        const hash=k=>{const v=Math.sin((px+py*71)*12.9898+k*78.233)*43758.5453;return v-Math.floor(v);};
        points.push({x:box.left-base.left+px-6,y:box.top-base.top+py-6,u:clamp((px-6)/Math.max(1,box.width)),alpha,dx:hash(1)*2-1,dy:-.2-hash(2),seed:hash(3)});
      }
      return {points,step,color:style.color,order:['left','right','center'][i]};
    });
  }
  function draw(sets,t,disappear){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for(const set of sets){ctx.fillStyle=set.color;for(const p of set.points){
      const q=particlePhase(p.u,t,set.order), away=disappear?q:1-q;
      const alpha=p.alpha*(1-Math.pow(away,p.seed<.09?2.8:.55));if(alpha<.006)continue;
      ctx.globalAlpha=alpha;const dot=set.step*(1-away*.35);ctx.fillRect(p.x+p.dx*away*15-dot/2,p.y+p.dy*away*15-dot/2,dot,dot);
    }}ctx.globalAlpha=1;
  }
  function transition(){
    const target=nextMaterialFrame(index), old=index;
    try{
      const a=capture(old), b=capture(target);show(old);
      if([...a,...b].some(s=>!s.points.length)){finish();return;}
      const rect=composition.getBoundingClientRect();canvas.width=Math.ceil(rect.width);canvas.height=Math.ceil(rect.height);
      composition.append(canvas);layers=[a,b];
      canvas.style.opacity='0';
      running=true;state('transition');let start=null,switched=false;
      // Brief native-to-particle crossfades prevent a hard jump in kerning,
      // raster detail and the original BUILD extrusion at transition boundaries.
      const blend=Math.min(110,timing.dissolve*.25,timing.assemble*.25);
      function blendFace(n,amount){
        const faces=n===0?originals:alts;
        for(const face of faces)face.style.opacity=String(amount);
        canvas.style.opacity=String(1-amount);
      }
      function tick(now){
        raf=0;if(!canRun()){pause();return;}
        if(start===null)start=now;
        const elapsed=now-start;
        if(elapsed>=timing.dissolve+timing.assemble){
          clearMotion();alts.forEach(o=>o.style.visibility='');show(target);transitions++;composition.dataset.materialTransitions=String(transitions);
          if(transitions>=timing.maxTransitions)finish();else schedule();return;
        }
        if(elapsed<timing.dissolve){
          blendFace(old,1-clamp(elapsed/blend));draw(layers[0],elapsed/timing.dissolve,true);
        }else{
          if(!switched){show(target,false);switched=true;}
          const t=elapsed-timing.dissolve;blendFace(target,clamp((t-timing.assemble+blend)/blend));
          draw(layers[1],t/timing.assemble,false);
        }
        raf=requestAnimationFrame(tick);
      }
      draw(a,0,true);raf=requestAnimationFrame(tick);
    }catch{finish();}
  }
  function pause(){
    if(stopped)return;
    // Interrupted transition rolls back to its last committed phrase. No hidden
    // face and no RAF or timer outside the viewport; restart hold on return.
    clearMotion();if(prepared){alts.forEach(o=>o.style.visibility='');show(index);}state('waiting');
  }
  function sync(){if(canRun())schedule();else pause();}
  // Never retain old-theme particle colours across a live theme change.
  function recolour(){if(running){pause();schedule();}}
  function preference(){if(reduce.matches||forced.matches)finish();}
  const observer=new IntersectionObserver(([entry])=>{visible=entry.intersectionRatio>=.85;sync();},{threshold:[0,.85,1]});
  observer.observe(title);
  gate=new MutationObserver(schedule);for(const n of [...nodes,section.querySelector('.bd-glass-row')].filter(Boolean))gate.observe(n,{attributes:true,attributeFilter:['data-kinetic-state','data-reveal-state','class']});
  resize=new ResizeObserver(()=>{if(prepared){pause();schedule();}});resize.observe(composition);
  document.addEventListener('visibilitychange',sync);reduce.addEventListener?.('change',preference);forced.addEventListener?.('change',preference);
  document.addEventListener('pp-motion-change',sync);
  document.addEventListener('pp-theme-change',recolour);
  document.fonts?.ready.then(schedule).catch(()=>{});
  return {stop:finish};
}
