const THEMES = new Set(['hero', 'split', 'light']);

export function initHeader() {
  const header = document.querySelector('#site-header');
  const nav = document.querySelector('#site-nav');
  const toggle = header.querySelector('.menu-toggle');
  let theme = header.getAttribute('data-header-theme') || 'hero';
  if (!THEMES.has(theme)) theme = 'hero';

  function close(focus = false) {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open menu');
    nav.classList.remove('is-open');
    header.classList.remove('is-menu-open');
    if (focus) toggle.focus();
  }

  function open() {
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Close menu');
    nav.classList.add('is-open');
    header.classList.add('is-menu-open');
  }

  toggle.addEventListener('click', () => {
    if (toggle.getAttribute('aria-expanded') === 'true') return close();
    open();
  });
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') close(true);
  });
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!header.contains(e.target)) close();
    },
    { passive: true }
  );
  matchMedia('(max-width:1024px), (pointer:coarse) and (max-width:1366px)')
    .addEventListener('change', () => close());

  function setTheme(next, { force = false } = {}) {
    const value = THEMES.has(next) ? next : 'hero';
    if (!force && value === theme) return theme;
    theme = value;
    header.setAttribute('data-header-theme', theme);
    header.classList.toggle('is-light', theme === 'light');
    return theme;
  }

  /**
   * Map hero scroll progress → theme with hysteresis to avoid boundary flicker.
   */
  function setThemeFromProgress(progress) {
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    let next = theme;
    if (theme === 'light') {
      if (p < 0.72) next = p < 0.1 ? 'hero' : 'split';
    } else if (theme === 'split') {
      if (p >= 0.78) next = 'light';
      else if (p < 0.1) next = 'hero';
    } else if (p >= 0.78) next = 'light';
    else if (p >= 0.14) next = 'split';
    else next = 'hero';
    return setTheme(next);
  }

  // Ensure SSR default matches runtime attribute even if markup was altered.
  setTheme(theme, { force: true });

  return {
    setTheme,
    setThemeFromProgress,
    /** Compatibility with earlier hero controller calls. */
    setLight(v) {
      return setTheme(v ? 'light' : 'hero');
    },
    close,
    getTheme: () => theme
  };
}
