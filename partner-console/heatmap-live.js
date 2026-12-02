window.PPConsoleHeatmap=function(workspace=document){
 const root=workspace.querySelector('[data-hm-live]');if(!root)return;
 const frame=root.querySelector('iframe'),stage=root.querySelector('.hm-live-stage'),status=root.querySelector('[data-hm-status]'),details=root.querySelector('[data-hm-details]');
 const points=JSON.parse(root.dataset.points),total=Number(root.dataset.total),mode=root.dataset.mode;
 let preview=null,geometry=null,initializing=false,scale=1,disposed=false,observer=null;
 // The console uses document scrolling today. Also support a future enclosing
 // scrollable workspace/dialog without forcing the document to jump.
 function forwardScroll(delta){
  if(disposed||!root.isConnected||!Number.isFinite(delta)||!delta)return;
  let remaining=delta;
  for(let el=stage.parentElement;el&&el!==document.body&&el!==document.documentElement;el=el.parentElement){
   if(!/^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY))continue;
   const max=Math.max(0,el.scrollHeight-el.clientHeight),before=el.scrollTop;
   const next=Math.max(0,Math.min(max,before+remaining));
   if(next!==before)el.scrollTo({top:next,behavior:'instant'});
   remaining-=next-before;if(Math.abs(remaining)<.0001)return;
  }
  window.scrollBy({top:remaining,behavior:'instant'});
 }
 function size(){if(disposed||!geometry)return;scale=Math.min(1,stage.clientWidth/geometry.width);frame.style.transform='scale('+scale+')';frame.style.top=(-geometry.cropTop*scale)+'px';frame.style.left=((stage.clientWidth-geometry.width*scale)/2)+'px';stage.style.height=Math.max(1,geometry.cropHeight*scale)+'px';}
 function render(){if(!preview)return;const r=preview.render(points,mode);if(geometry&&!geometry.warning)status.textContent=['click','pointer'].includes(mode)&&r.mapped<total?'Live section · '+r.mapped.toLocaleString()+' of '+total.toLocaleString()+' mapped':'Live section';if(details&&['click','pointer'].includes(mode))details.textContent='Element mapped: '+r.element.toLocaleString()+' · Matching geometry: '+r.geometry.toLocaleString()+' · Relative estimate: '+r.relative.toLocaleString()+' · Control center estimate: '+r.center.toLocaleString()+' · Count only: '+Math.max(0,total-r.mapped).toLocaleString()+'. Historical and responsive positions may be approximate.';}
 async function init(){if(disposed||initializing)return;initializing=true;try{
   for(let i=0;i<100;i++){if(disposed)return;preview=frame.contentWindow?.PPHeatmapPreview;if(preview)break;await new Promise(r=>setTimeout(r,100));}
   if(!preview)throw Error('Preview unavailable. Reload the console.');
   geometry=await Promise.race([preview.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Preview timed out. Reload to retry.')),20000))]);
   if(disposed||!root.isConnected)return;
   frame.style.width=geometry.width+'px';frame.style.height=geometry.height+'px';
   size();preview.connectScroll({scale:()=>scale,forward:forwardScroll});render();if(geometry.warning)status.textContent=geometry.warning;root.dataset.ready='1';
  }catch(e){if(disposed)return;preview=null;status.textContent='Live preview unavailable. Recorded totals are retained.';root.dataset.ready='error';if(details)details.textContent=total.toLocaleString()+' samples recorded; preview could not be rendered. Reload to retry.';}}
 frame.addEventListener('load',init,{once:true});void init();
 if(window.ResizeObserver){observer=new ResizeObserver(size);observer.observe(stage);}else window.addEventListener('resize',size);
 return ()=>{disposed=true;observer?.disconnect();window.removeEventListener('resize',size);frame.removeEventListener('load',init);};
};
