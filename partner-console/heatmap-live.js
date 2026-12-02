(()=>{
 const root=document.querySelector('[data-hm-live]');if(!root)return;
 const frame=root.querySelector('iframe'),stage=root.querySelector('.hm-live-stage'),status=root.querySelector('[data-hm-status]'),details=root.querySelector('[data-hm-details]'),slider=root.querySelector('[data-hm-opacity]'),value=root.querySelector('[data-hm-opacity-value]'),show=root.querySelector('[data-hm-show]');
 const points=JSON.parse(root.dataset.points),total=Number(root.dataset.total),mode=root.dataset.mode;
 let preview=null,geometry=null,initializing=false;
 function size(){if(!geometry)return;const scale=Math.min(1,stage.clientWidth/geometry.width);frame.style.transform='scale('+scale+')';frame.style.top=(-geometry.cropTop*scale)+'px';frame.style.left=((stage.clientWidth-geometry.width*scale)/2)+'px';stage.style.height=Math.max(1,geometry.cropHeight*scale)+'px';}
 function render(){if(!preview)return;const r=preview.render(points,mode,Number(slider?.value??80)/100,show?.checked??true);if(geometry&&!geometry.warning)status.textContent=['click','pointer'].includes(mode)&&r.mapped<total?'Live section · '+r.mapped.toLocaleString()+' of '+total.toLocaleString()+' mapped':'Live section';if(value)value.textContent=slider.value+'%';if(details&&['click','pointer'].includes(mode))details.textContent='Element mapped: '+r.element.toLocaleString()+' · Matching geometry: '+r.geometry.toLocaleString()+' · Relative estimate: '+r.relative.toLocaleString()+' · Control center estimate: '+r.center.toLocaleString()+' · Count only: '+Math.max(0,total-r.mapped).toLocaleString()+'. Historical and responsive positions may be approximate.';}
 async function init(){if(initializing)return;initializing=true;try{
   for(let i=0;i<100;i++){preview=frame.contentWindow?.PPHeatmapPreview;if(preview)break;await new Promise(r=>setTimeout(r,100));}
   if(!preview)throw Error('Preview unavailable. Reload the console.');
   geometry=await Promise.race([preview.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Preview timed out. Reload to retry.')),20000))]);
   frame.style.width=geometry.width+'px';frame.style.height=geometry.height+'px';
   size();render();if(geometry.warning)status.textContent=geometry.warning;root.dataset.ready='1';
  }catch(e){preview=null;status.textContent='Live preview unavailable. Recorded totals are retained.';root.dataset.ready='error';if(details)details.textContent=total.toLocaleString()+' samples recorded; preview could not be rendered. Reload to retry.';}}
 frame.addEventListener('load',init,{once:true});void init();
 if(window.ResizeObserver)new ResizeObserver(size).observe(stage);else window.addEventListener('resize',size);
 slider?.addEventListener('input',render);show?.addEventListener('change',render);
})();
