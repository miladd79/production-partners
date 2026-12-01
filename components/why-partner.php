<?php
require_once __DIR__ . '/slider-images.php';
$whyMetrics = [
    ['years', 12, 'Years of Industry Experience'],
    ['facility', 2000, 'Sq. Ft. Production Facility'],
    ['projects', 300, 'Projects Delivered'],
    ['partnerships', 5, 'White-label Partnerships'],
];
$whyServices = [
    ['id'=>'print', 'name'=>'Print.', 'title'=>'Large & Small Format Printing', 'copy'=>'Complete printing solutions for diverse applications.'],
    ['id'=>'fabricate', 'name'=>'Fabricate.', 'title'=>'Complete Signage Solutions', 'copy'=>'Custom, multi-layer, dimensional and branded signage.'],
    ['id'=>'install', 'name'=>'Install.', 'title'=>'Professional Installation', 'copy'=>'Indoor and outdoor graphics, wall, window and floor applications.'],
];
?>
<section class="wp" id="why-partner" aria-labelledby="wp-title">
  <div class="wp-shell">
    <div class="wp-intro">
      <p class="wp-eyebrow" data-kinetic="simple" data-kinetic-priority="early" data-kinetic-speed="quick"><span class="wp-dot" aria-hidden="true"></span>Why partner with us</p>
      <h2 id="wp-title" class="wp-title">
        <span data-kinetic="line-stack">The capability</span>
        <span data-kinetic="line-stack" data-kinetic-delay="130">behind creativity.</span>
      </h2>
      <p class="wp-lead" data-kinetic="subtle">We partner with interior design firms and creative agencies for print production, custom fabrication, and installation.</p>
    </div>
    <dl class="wp-metrics">
      <?php foreach ($whyMetrics as [$metricKey,$number,$label]): ?>
      <div class="wp-metric" data-wp-metric="<?= e($metricKey) ?>">
        <dt class="wp-metric-label"><?= e($label) ?></dt>
        <dd class="wp-metric-number">
          <span class="bd-sr"><?= e(number_format($number)) ?>+</span>
          <span class="wp-metric-visual" aria-hidden="true">
            <span class="wp-metric-icon">
              <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" focusable="false">
              <?php if ($metricKey === 'years'): ?>
                <circle cx="24" cy="25" r="16"/><path d="M24 9V5m-5 0h10M13 14l-3-3M24 12v3m0 20v3M11 25h3m20 0h3" opacity=".65"/>
                <g class="wp-metric-hover"><g class="wp-metric-motion wp-metric-clock"><path class="wp-metric-accent" d="M24 16v9l7 4"/><circle cx="24" cy="25" r="1.8" fill="currentColor" stroke="none"/></g></g>
              <?php elseif ($metricKey === 'facility'): ?>
                <path d="M5 20 24 9 43 20v20H5ZM5 20h38M12 40V27h24v13M17 32h14m-14 4h14"/>
                <g class="wp-metric-hover"><g class="wp-metric-motion"><path class="wp-metric-accent" d="M8 15 24 5l16 10M8 15v-5m32 5v-5"/></g></g>
              <?php elseif ($metricKey === 'projects'): ?>
                <path d="M8 16h23v27H8zM13 22h11m-11 5h11m-11 5h8"/>
                <g class="wp-metric-hover"><g class="wp-metric-motion"><path d="M17 10h23v27H17z" fill="var(--wp-card)"/><path d="M23 16h11m-11 5h11" opacity=".65"/><path class="wp-metric-accent" d="m23 28 4 4 7-8"/></g></g>
              <?php else: ?>
                <path d="M19 30l-4 4a7 7 0 0 1-10-10l9-9a7 7 0 0 1 10 0"/>
                <g class="wp-metric-hover"><g class="wp-metric-motion"><path d="m29 18 4-4a7 7 0 0 1 10 10l-9 9a7 7 0 0 1-10 0"/><path class="wp-metric-accent" d="m17 31 14-14"/></g></g>
              <?php endif; ?>
              </svg>
            </span>
            <span class="wp-number-mask">
              <span class="wp-number-reserve wp-number-visual"><?= e(number_format($number)) ?><span class="wp-plus">+</span></span>
              <span class="wp-number-visual wp-number-current"><span data-wp-count="<?= $number ?>"><?= e(number_format($number)) ?></span><span class="wp-plus">+</span></span>
            </span>
          </span>
        </dd>
      </div>
      <?php endforeach; ?>
    </dl>
    <div class="wp-capabilities">
      <div class="wp-menu" data-element-reveal="panel" data-reveal-speed="quick">
        <h3 class="wp-eyebrow" id="wp-services-title" data-kinetic="simple" data-kinetic-priority="early" data-kinetic-speed="quick"><span class="wp-dot" aria-hidden="true"></span>Our capabilities</h3>
        <div class="wp-tabs" aria-labelledby="wp-services-title">
          <?php foreach ($whyServices as $service): $key = $service['id']; ?>
          <button type="button" class="wp-tab" id="wp-tab-<?= e($key) ?>" data-wp-tab="<?= e($key) ?>" aria-controls="wp-panel-<?= e($key) ?>" disabled>
            <span class="wp-icon" aria-hidden="true">
              <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" focusable="false">
              <?php if ($key === 'print'): ?>
                <path d="M8 13 42 6 56 16 22 24ZM8 13v14l14 11 34-8V16M22 24v14M14 23l4 3"/>
                <g class="wp-icon-action"><path d="M16 33v17l27 10 7-9V32"/><path class="wp-icon-accent" d="m23 44 19 6m-19-1 19 6M29 28l17-4"/></g>
              <?php elseif ($key === 'fabricate'): ?>
                <path d="m6 41 25-12 27 13-25 13ZM6 41v6l27 13 25-12v-6M33 55v5"/>
                <path d="m6 28 25-12 27 13-25 13ZM6 28v6l27 13 25-12v-6M33 42v5"/>
                <g class="wp-icon-action wp-icon-accent"><path d="M6 15 31 3l27 13-25 13ZM6 15v6l27 13 25-12v-6M33 29v5"/></g>
              <?php else: ?>
                <path d="M10 12 49 5v49l-39 7ZM49 5l6 4v48l-6-3M10 61l6 2 39-6"/><path opacity=".5" stroke-dasharray="2 4" d="M29 12v43M14 36l30-6"/>
                <g class="wp-icon-action wp-icon-accent"><path d="m18 24 24-5v27l-24 5ZM23 35l5 5 9-13"/></g>
              <?php endif; ?>
              </svg>
            </span>
            <span class="wp-tab-copy"><span class="wp-tab-title" data-kinetic="subtle" data-kinetic-priority="early" data-kinetic-speed="quick"><?= e($service['title']) ?></span><span class="wp-tab-description" data-kinetic="subtle" data-kinetic-priority="early" data-kinetic-speed="quick"><?= e($service['copy']) ?></span></span>
            <span class="wp-tab-arrow" aria-hidden="true"><?= pp_icon('arrow-diagonal', ['size'=>'18','decorative'=>true]) ?></span>
          </button>
          <?php endforeach; ?>
        </div>
      </div>
      <div class="wp-media">
        <?php foreach ($whyServices as $service):
            $key = $service['id'];
            $images = bd_slider_images(__DIR__ . '/../assets/media/' . $key);
        ?>
        <div class="wp-panel bd-media" id="wp-panel-<?= e($key) ?>" data-wp-panel="<?= e($key) ?>" data-bd-slider aria-label="<?= e($service['title']) ?> photographs">
          <div class="wp-frame bd-photo-frame"<?= count($images)>1 ? ' data-multiple' : '' ?>>
            <div class="bd-photo-visual">
              <div class="wp-placeholder" aria-hidden="true">
                <svg viewBox="0 0 180 100" fill="none" stroke="currentColor" stroke-width=".8"><path d="M20 75 90 17l70 58-70 17ZM20 75V31l70-22 70 22v44M20 31l70 28 70-28M90 59v33"/><path stroke-dasharray="3 5" d="M90 9v83M20 75h140"/></svg>
                <span><?= e($service['name']) ?></span><small>Photography to be added</small>
              </div>
              <?php foreach ($images as $i=>$name): ?>
              <img class="bd-slide<?= $i===0 ? ' is-current' : '' ?>" <?= $i===0 ? 'src' : 'data-src' ?>="assets/media/<?= e($key) ?>/<?= e(rawurlencode($name)) ?>" alt="<?= e($service['title']) ?> photograph <?= $i+1 ?>" <?= $i===0 ? 'loading="lazy"' : 'aria-hidden="true"' ?> decoding="async">
              <?php endforeach; ?>
            </div>
          </div>
          <div class="wp-navigation-slot">
            <?php if (count($images)>1): ?>
            <div class="bd-slide-navigation" hidden>
              <div class="bd-slide-dots" role="group" aria-label="Choose <?= e($key) ?> photograph">
                <?php foreach ($images as $i=>$name): ?>
                <button type="button" class="bd-slide-dot" data-slide-index="<?= $i ?>" aria-label="Show <?= e($key) ?> photograph <?= $i+1 ?>"<?= $i===0 ? ' aria-current="true"' : '' ?>><span aria-hidden="true"></span></button>
                <?php endforeach; ?>
              </div>
              <div class="bd-slide-rail" aria-hidden="true"><span></span></div>
              <span class="bd-slide-count" aria-hidden="true"><span data-slide-current>01</span> / <?= e(str_pad((string)count($images),2,'0',STR_PAD_LEFT)) ?></span>
            </div>
            <?php else: ?>
            <span class="wp-media-caption"><?= e($service['title']) ?></span>
            <?php endif; ?>
          </div>
        </div>
        <?php endforeach; ?>
      </div>
    </div>
  </div>
</section>
