// Sidebar theme persists server-side without discarding the current page or form draft.
(()=>{
  const form=document.querySelector('[data-pp-theme]');if(!form||!window.fetch||!window.AbortController)return;
  const feedback=document.querySelector('[data-pp-theme-feedback]'),buttons=[...form.querySelectorAll('button[name=theme]')];
  let busy=false;
  form.addEventListener('submit',async e=>{
    const theme=e.submitter?.value;if(theme!=='light'&&theme!=='dark')return;
    e.preventDefault();if(busy||document.documentElement.dataset.theme===theme)return;
    busy=true;buttons.forEach(b=>b.disabled=true);feedback.textContent='Saving theme…';
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    try{
      const data=new URLSearchParams(new FormData(form));data.set('theme',theme);
      const r=await fetch(form.getAttribute('action')||location.href,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},body:data,signal:controller.signal});
      if(!r.ok||!r.headers.get('Content-Type')?.includes('application/json'))throw Error('Theme not confirmed');
      const result=await r.json();if(result.ok!==true||result.theme!==theme)throw Error('Theme not confirmed');
      document.documentElement.dataset.theme=theme;
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.value===theme)));
      feedback.textContent='Theme saved.';
    }catch{feedback.textContent='Theme could not be confirmed. Reload to check or retry.';}
    finally{clearTimeout(timer);busy=false;buttons.forEach(b=>b.disabled=false);}
  });
})();
