<?php
require_once __DIR__ . "/slider-images.php";
$bdImages = bd_slider_images(__DIR__ . '/../assets/media/slider section');
?>
<div class="bd-media" data-bd-slider role="region" aria-label="Project photography">
  <div class="bd-photo-frame" data-element-reveal="image">
    <div class="bd-photo-visual" data-reveal-visual>
      <div class="bd-photo-placeholder" aria-hidden="true">
        <svg viewBox="0 0 240 280" fill="none" focusable="false"><path d="M24 240V55L120 19L216 55V240M24 55L120 103L216 55M120 103V257M24 240L120 257L216 240M24 145L120 103L216 145" stroke="currentColor" stroke-width=".8"/><path d="M45 220V76L105 107V232M135 232V107L195 76V220" stroke="currentColor" stroke-width=".7"/><circle cx="120" cy="103" r="37" stroke="currentColor" stroke-dasharray="2 5"/></svg>
        <span>Project photography</span>
      </div>
      <?php foreach ($bdImages as $i => $name): ?>
      <img class="bd-slide<?= $i === 0 ? ' is-current' : '' ?>" <?= $i === 0 ? 'src' : 'data-src' ?>="assets/media/slider%20section/<?= e(rawurlencode($name)) ?>" alt="Project photograph <?= $i + 1 ?>" <?= $i === 0 ? 'loading="lazy"' : 'aria-hidden="true"' ?> decoding="async">
      <?php endforeach; ?>
    </div>
  </div>
  <div class="bd-glass-row" data-element-reveal="glass">
    <span class="bd-glass" data-bd-glass data-reveal-visual aria-hidden="true"><span class="bd-reflection"></span></span>
    <p class="bd-services" data-kinetic="subtle" data-kinetic-priority="early"><span>Print.</span><span class="bd-service-divider" aria-hidden="true"></span><span>Fabricate.</span><span class="bd-service-divider" aria-hidden="true"></span><span>Install.</span></p>
  </div>
  <?php if (count($bdImages) > 1): ?>
  <div class="bd-slide-navigation" hidden>
    <div class="bd-slide-dots" role="group" aria-label="Choose photograph">
      <?php foreach ($bdImages as $i => $name): ?>
      <button type="button" class="bd-slide-dot" data-slide-index="<?= $i ?>" aria-label="Show photograph <?= $i + 1 ?>"<?= $i === 0 ? ' aria-current="true"' : '' ?>><span aria-hidden="true"></span></button>
      <?php endforeach; ?>
    </div>
    <div class="bd-slide-rail" aria-hidden="true"><span></span></div>
    <span class="bd-slide-count" aria-hidden="true"><span data-slide-current>01</span> / <?= e(str_pad((string)count($bdImages), 2, '0', STR_PAD_LEFT)) ?></span>
  </div>
  <?php endif; ?>
</div>
