/* Responsive navigation drawer; existing shell and AJAX navigation remain authoritative. */
(()=>{
 const shell=document.querySelector('.live-shell'),menu=shell?.querySelector('#pp-console-navigation'),
 toggle=shell?.querySelector('[data-pp-menu-toggle]'),close=shell?.querySelector('[data-pp-menu-close]'),
 backdrop=shell?.querySelector('[data-pp-menu-backdrop]'),main=shell?.querySelector('main.main');
 if(!shell||!menu||!toggle||!close||!backdrop||!main||!window.matchMedia)return;
 const media=window.matchMedia('(max-width:1024px), (pointer:coarse) and (max-width:1366px)');
 let opened=false;
 const focusable=()=>Array.from(menu.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(n=>n.getClientRects().length>0&&!n.closest('[hidden]'));
 function focus(node){node?.focus({preventScroll:true});}
 function sync(){
  const mobile=media.matches;
  if(!mobile)opened=false;
  shell.dataset.menuOpen=String(opened);
  toggle.setAttribute('aria-expanded',String(opened));toggle.setAttribute('aria-label',opened?'Close navigation':'Open navigation');
  backdrop.hidden=!opened;
  document.documentElement.classList.toggle('pp-mobile-menu-lock',opened);
  menu.inert=mobile&&!opened;main.inert=opened;
  if(opened){menu.setAttribute('role','dialog');menu.setAttribute('aria-modal','true');}
  else{menu.removeAttribute('role');menu.removeAttribute('aria-modal');}
 }
 function show(){if(!media.matches||opened||main.querySelector('dialog[open]'))return;opened=true;sync();focus(close);}
 function hide(restore=true){if(!opened)return;opened=false;sync();if(restore&&media.matches)focus(toggle);}
 toggle.addEventListener('click',()=>opened?hide():show());
 close.addEventListener('click',()=>hide());
 backdrop.addEventListener('click',()=>hide());
 menu.addEventListener('click',e=>{
  if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.defaultPrevented)return;
  if(e.target.closest?.('a.live-nav'))hide();
 });
 document.addEventListener('keydown',e=>{
  if(!opened)return;
  if(e.key==='Escape'){e.preventDefault();hide();return;}
  if(e.key!=='Tab')return;
  const nodes=focusable();if(!nodes.length){e.preventDefault();focus(close);return;}
  const first=nodes[0],last=nodes[nodes.length-1],active=document.activeElement;
  if(e.shiftKey&&(active===first||!menu.contains(active))){e.preventDefault();focus(last);}
  else if(!e.shiftKey&&(active===last||!menu.contains(active))){e.preventDefault();focus(first);}
 });
 document.addEventListener('focusin',e=>{if(opened&&!menu.contains(e.target))focus(close);});
 function resize(){const wasOpen=opened,hadMenuFocus=menu.contains(document.activeElement);sync();if(media.matches&&!opened&&hadMenuFocus)focus(toggle);else if(!media.matches&&wasOpen&&document.activeElement===close)focus(menu.querySelector('a[aria-current="page"]')||menu.querySelector('a[href]'));}
 if(media.addEventListener)media.addEventListener('change',resize);else media.addListener(resize);
 window.addEventListener('popstate',()=>hide());
 window.addEventListener('pagehide',()=>hide(false));
 shell.classList.add('pp-mobile-ready');resize();
})();
