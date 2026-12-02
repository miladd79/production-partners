export function initTheme() {
  const root = document.documentElement;
  const theme = document.querySelector('.theme-toggle');
  if(root.dataset.heatmapPreview==='1'){if(theme){theme.disabled=false;theme.setAttribute('aria-pressed',String(root.dataset.theme==='dark'));}return;}
  const motion = document.querySelector('.motion-preference');
  const system = matchMedia('(prefers-color-scheme: dark)');
  let explicit = false, switchingTimer;
  try { explicit = ['light','dark'].includes(localStorage.getItem('pp-theme')); } catch {}
  function setTheme(value, persist = false) {
    // Switch the surface and its ink together, never tween through a low-contrast
    // mid-tone. The custom orbit/sun/moon still animates independently.
    if(root.dataset.theme !== value){
      root.setAttribute('data-theme-changing','');
      clearTimeout(switchingTimer);
      switchingTimer=setTimeout(()=>root.removeAttribute('data-theme-changing'),350);
    }
    root.dataset.theme = value;
    if (theme) { theme.setAttribute('aria-pressed', String(value === 'dark')); theme.title = value === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'; }
    if (persist) { explicit = true; try {localStorage.setItem('pp-theme',value);} catch {} }
    document.dispatchEvent(new Event('pp-theme-change'));
  }
  function setMotion(value, persist = false) {
    root.dataset.motion = value;
    if (motion) {motion.setAttribute('aria-pressed',String(value === 'off'));motion.textContent = value === 'off' ? 'Resume decorative motion' : 'Pause decorative motion';}
    if(persist) {try {localStorage.setItem('pp-motion',value);} catch {}}
    document.dispatchEvent(new Event('pp-motion-change'));
  }
  setTheme(root.dataset.theme || (system.matches?'dark':'light'));
  setMotion(root.dataset.motion || 'on');
  if(theme){theme.disabled=false;theme.addEventListener('click',()=>setTheme(root.dataset.theme==='dark'?'light':'dark',true));}
  if(motion){root.setAttribute('data-motion-control','');motion.disabled=false;motion.addEventListener('click',()=>setMotion(root.dataset.motion==='off'?'on':'off',true));}
  system.addEventListener?.('change', e=>{if(!explicit)setTheme(e.matches?'dark':'light');});
  window.addEventListener('storage',e=>{if(e.key==='pp-theme'){explicit=['light','dark'].includes(e.newValue);setTheme(explicit?e.newValue:system.matches?'dark':'light');}if(e.key==='pp-motion')setMotion(e.newValue==='off'?'off':'on');});
}

initTheme();
