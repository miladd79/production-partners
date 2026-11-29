<header class="site-header" id="site-header" data-header-theme="hero">
  <div class="header-shell">
    <a class="brand" href="<?= e($site['home']) ?>" aria-label="I as Idea — main website">
      <?php if ($media['logo'] !== ''): ?><img src="<?= e($media['logo']) ?>" alt="<?= e($site['name']) ?>" width="150" height="44"><?php else: ?><span>ias<span class="brand-mark">idea.</span></span><?php endif; ?>
    </a>
    <nav id="site-nav" class="site-nav" aria-label="Main navigation">
      <a href="#main">Home</a>
      <a href="#selected-work">Our Work</a>
      <a class="nav-external" href="<?= e($site['home']) ?>">Main Website <?= pp_icon('external', ['size' => '14', 'decorative' => true]) ?></a>
      <a class="button header-cta header-cta--menu" href="<?= e($site['contact']) ?>"><span class="button-label">Let's Talk</span><span class="button-icon" aria-hidden="true"><?= pp_icon('arrow-diagonal', ['size' => '16', 'decorative' => true]) ?></span></a>
    </nav>
    <div class="header-actions">
      <button type="button" class="theme-toggle" aria-label="Dark mode" aria-pressed="false" title="Switch colour theme" disabled>
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
          <g class="theme-orbit"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width=".65" stroke-dasharray="1 3" opacity=".45"/><circle cx="19.1" cy="4.9" r="1.5" fill="#D52B1E"/></g>
          <g class="theme-sun" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"><circle cx="12" cy="12" r="4.3"/><path d="M12 4.8V6M12 18V19.2M4.8 12H6M18 12H19.2M6.9 6.9L7.9 7.9M16.1 16.1L17.1 17.1M17.1 6.9L16.1 7.9M7.9 16.1L6.9 17.1"/></g>
          <path class="theme-moon" d="M15.9 16.8A6.1 6.1 0 0 1 9.2 7.1a6.7 6.7 0 1 0 6.7 9.7Z" fill="currentColor"/>
          <path class="theme-star" d="M16 6.3l.75 2.25L19 9.3l-2.25.75L16 12.3l-.75-2.25L13 9.3l2.25-.75Z" fill="currentColor"/>
        </svg>
      </button>
      <a class="button header-cta header-cta--desktop" href="<?= e($site['contact']) ?>"><span class="button-label">Let's Talk</span><span class="button-icon" aria-hidden="true"><?= pp_icon('arrow-diagonal', ['size' => '16', 'decorative' => true]) ?></span></a>
      <button class="menu-toggle" type="button" aria-controls="site-nav" aria-expanded="false" aria-label="Open menu">
        <span class="menu-toggle-icon menu-toggle-icon--open"><?= pp_icon('menu', ['size' => '20', 'decorative' => true]) ?></span>
        <span class="menu-toggle-icon menu-toggle-icon--close"><?= pp_icon('close', ['size' => '20', 'decorative' => true]) ?></span>
      </button>
    </div>
  </div>
</header>
