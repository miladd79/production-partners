(()=>{
 window.PPConsoleChatContacts=function(root){
  const el=root.querySelector('[data-chat-contacts]');if(!el)return null;
  const search=el.querySelector('[data-contact-search]'),feedback=el.querySelector('[data-contact-feedback]');
  let disposed=false;
  search.addEventListener('input',()=>{const term=search.value.trim().toLowerCase();for(const row of el.querySelectorAll('[data-contact-row]'))row.hidden=!Array.from(row.cells).slice(0,3).some(cell=>cell.textContent.toLowerCase().includes(term));});
  el.addEventListener('click',async e=>{
   const b=e.target.closest('[data-contact-revoke]');if(!b||b.disabled||disposed)return;
   if(!window.confirm('Record withdrawal of promotional email permission?'))return;
   b.disabled=true;feedback.textContent='';
   try{
    const r=await fetch('/partner-console/chat-api.php',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'revoke_marketing',reference:b.dataset.contactRevoke,csrf:el.dataset.csrf})});
    const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Unable to save withdrawal.');
    if(!disposed){b.closest('tr').querySelector('[data-contact-permission]').textContent='Withdrawn';b.replaceWith(document.createTextNode('—'));feedback.textContent='Marketing permission withdrawn.';}
   }catch(err){if(!disposed){feedback.textContent=err.message;b.disabled=false;}}
  });
  return ()=>{disposed=true;};
 };
})();
