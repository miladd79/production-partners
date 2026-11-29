/* Synchronous, before styles: avoids a light first paint for returning users. */
(() => {
  const root = document.documentElement;
  let saved, motion;
  try { saved = localStorage.getItem('pp-theme'); motion = localStorage.getItem('pp-motion'); } catch {}
  root.dataset.theme = saved === 'dark' || saved === 'light' ? saved : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  root.dataset.motion = motion === 'off' ? 'off' : 'on';
})();
