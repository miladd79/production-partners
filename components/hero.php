<?php
$heroDesktopPoster = $heroMediaConfig['video']['desktop_poster'] ?? $hero['url'];
$heroMobilePoster = $heroMediaConfig['video']['mobile_poster'] ?? $hero['url'];
$showVideo = ($heroMediaConfig['mode'] ?? 'image') === 'video';
// Optional generated previews are keyed by the configured poster path. A new
// media version never accidentally uses the preview of an older poster.
$previewFile = __DIR__ . '/../config/hero-previews.php';
$heroPreviews = is_file($previewFile) ? require $previewFile : [];
$desktopPreview = $heroPreviews[$heroDesktopPoster] ?? '';
$mobilePreview = $heroPreviews[$heroMobilePoster] ?? '';
$mobileMax = max(1, (int)($heroMediaConfig['video']['mobile_max_width'] ?? 800));
?>
<section class="hero-experience" id="hero-experience" aria-labelledby="hero-title" data-hero-mode="<?= e($heroMediaConfig['mode']) ?>">
  <script type="application/json" id="hero-media-config"><?= json_encode($heroMediaConfig, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS) ?></script>
  <div class="hero-stage" id="hero-stage">
    <div class="hero-intro" id="hero-intro">
      <div class="hero-backdrop">
        <?php if ($showVideo): ?>
        <?php if ($desktopPreview && $mobilePreview): ?>
        <picture class="hero-preview" aria-hidden="true">
          <source media="(max-width: <?= $mobileMax ?>px)" srcset="<?= e($mobilePreview) ?>">
          <img src="<?= e($desktopPreview) ?>" alt="" decoding="sync" style="object-position:<?= e(focal($hero)) ?>">
        </picture>
        <?php endif; ?>
        <picture>
          <source media="(max-width: <?= $mobileMax ?>px)" srcset="<?= e($heroMobilePoster) ?>">
          <img class="hero-photo" id="hero-photo" src="<?= e($heroDesktopPoster) ?>" alt="" aria-hidden="true" data-focal="<?= e(focal($hero)) ?>" data-color-src="<?= e($heroDesktopPoster) ?>" data-poster-desktop="<?= e($heroDesktopPoster) ?>" data-poster-mobile="<?= e($heroMobilePoster) ?>" style="object-position:<?= e(focal($hero)) ?>" fetchpriority="high" decoding="async">
        </picture>
        <video class="hero-video" id="hero-video" muted playsinline loop preload="metadata" aria-hidden="true" disablePictureInPicture disableRemotePlayback></video>
        <?php else: ?>
        <img class="hero-photo" id="hero-photo" src="<?= e($hero['url']) ?>" alt="" aria-hidden="true" data-focal="<?= e(focal($hero)) ?>" data-color-src="<?= e($hero['url']) ?>" style="object-position:<?= e(focal($hero)) ?>" fetchpriority="high" decoding="async">
        <?php endif; ?>
      </div>
      <div class="hero-shade" aria-hidden="true">
        <span class="hero-shade-base"></span>
        <span class="hero-shade-top"></span>
        <span class="hero-shade-center"></span>
        <span class="hero-shade-bottom"></span>
      </div>
      <div class="hero-content" id="hero-content">
        <p class="eyebrow hero-eyebrow"><span class="hero-eyebrow-pill"><span class="hero-eyebrow-motif" aria-hidden="true"><?= pp_icon('tiles', ['size' => '14', 'decorative' => true]) ?></span><span class="hero-eyebrow-text">WHITE-LABEL PRODUCTION &amp; INSTALLATION PARTNER</span></span></p>
        <h1 id="hero-title">
          <span class="hero-line"><span class="hero-line-inner">Your Design.</span></span>
          <span class="hero-line"><span class="hero-line-inner">Our Expertise.</span></span>
          <span class="hero-line hero-line--emphasis"><span class="hero-line-inner">Seamless Execution.</span></span>
        </h1>
        <p class="hero-description">White-label printing, fabrication and installation for interior design firms and creative agencies.</p>
        <div class="hero-actions">
          <a class="button button-light button-cta-primary" href="#project-handoff"><span class="button-label">Discuss Your Project</span><span class="button-icon" aria-hidden="true"><?= pp_icon('arrow-diagonal', ['size' => '18', 'decorative' => true]) ?></span></a>
          <a class="text-link" href="#selected-work"><span class="text-link-label">Explore Our Work</span><?= pp_icon('arrow-down', ['size' => '16', 'decorative' => true, 'class' => 'text-link-icon']) ?></a>
        </div>
      </div>
      <div class="hero-meta">
        <span><?= e($site['location']) ?></span>
        <a href="#selected-work" class="scroll-link"><span>Scroll to explore</span><?= pp_icon('arrow-down', ['size' => '16', 'decorative' => true, 'class' => 'scroll-link-icon']) ?></a>
        <span class="hero-meta-end">
          <?php if ($showVideo): ?>
          <button type="button" class="hero-video-toggle" id="hero-video-toggle" aria-pressed="false" aria-label="Pause background video" hidden>
            <span class="hero-video-toggle-icon hero-video-toggle-icon--pause" aria-hidden="true"><?= pp_icon('pause', ['size' => '14', 'decorative' => true]) ?></span>
            <span class="hero-video-toggle-icon hero-video-toggle-icon--play" aria-hidden="true"><?= pp_icon('play', ['size' => '14', 'decorative' => true]) ?></span>
            <span class="hero-video-toggle-label">Pause video</span>
          </button>
          <?php endif; ?>
          <span>Print / Fabricate / Install</span>
        </span>
      </div>
    </div>
    <section class="work" id="work-section" aria-labelledby="work-title">
      <div class="work-heading" id="work-heading">
        <div class="section-eyebrow"><p class="eyebrow">WHAT WE DELIVER</p></div>
        <h2 id="work-title" tabindex="-1">Design made <span>tangible.</span></h2>
        <p class="work-note">Explore the ways we bring creative visions into physical spaces.</p>
      </div>
      <div class="project-grid" id="project-grid">
        <?php foreach ($projects as $i => $project): ?>
          <a class="project-card" href="<?= e($project['url']) ?>" data-index="<?= $i ?>" data-title="<?= e($project['title']) ?>" data-demo="<?= $project['placeholder'] ? 'true' : 'false' ?>" aria-haspopup="dialog" aria-label="Explore <?= e($project['title']) ?> collection">
            <div class="card-rotor">
              <?php if ($i < 4): ?><div class="card-front" aria-hidden="true"><?php if ($showVideo): ?><picture><source media="(max-width: <?= $mobileMax ?>px)" srcset="<?= e($heroMobilePoster) ?>"><?php endif; ?><img src="<?= e($showVideo ? $heroDesktopPoster : $hero['url']) ?>" alt="" style="object-position:<?= e(focal($hero)) ?>" decoding="async" data-hero-panel-src><?php if ($showVideo): ?></picture><?php endif; ?></div><?php endif; ?>
              <div class="card-back"><img src="<?= e($project['url']) ?>" alt="" style="object-position:<?= e(focal($project)) ?>" decoding="async" loading="eager"></div>
            </div>
            <div class="card-caption"><span class="portfolio-card-copy"><span class="portfolio-card-name"><?= e($project['title']) ?></span><span class="portfolio-card-hint"><?= $project['placeholder'] ? 'Photography coming soon' : 'Explore the collection' ?></span></span><span class="card-arrow" aria-hidden="true"><?= pp_icon('arrow-diagonal', ['size' => '14', 'decorative' => true]) ?></span></div>
          </a>
        <?php endforeach; ?>
      </div>
      <div id="selected-work" class="work-anchor" aria-hidden="true"></div>
    </section>
  </div>
</section>
