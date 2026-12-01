<?php
$hwwSteps = [
    ['align', 'Align', 'We review your design, site requirements and timeline to establish a clear production plan.', 'Concept illustration of a front elevation with green slats and an iasidea. sign.', 3000],
    ['engineer', 'Engineer', 'We turn your design into production-ready specifications, with suitable materials and fabrication methods.', 'Concept illustration of the exploded signage assembly, from backing to finished panel.', 4000],
    ['produce', 'Produce', 'Precision printing, fabrication and quality checks keep production aligned with your approved design.', 'Concept illustration of a fabricated signage panel and three material samples.', 3000],
    ['deliver', 'Deliver', 'We coordinate delivery and professional installation to bring your design into the finished space.', 'Concept rendering of the signage installed in a reception area with architectural lighting.', 4000],
];
?>
<section class="hww" id="how-we-work" aria-labelledby="hww-title">
  <div class="hww-shell">
    <header class="hww-intro">
      <p class="hww-eyebrow" data-kinetic="simple" data-kinetic-priority="early" data-kinetic-speed="quick"><span aria-hidden="true"></span>How we work</p>
      <h2 id="hww-title" class="hww-title"><span data-kinetic="line-stack" data-kinetic-priority="early" data-kinetic-speed="quick">From concept.</span><span data-kinetic="line-stack" data-kinetic-priority="early" data-kinetic-speed="quick">To completion.</span></h2>
      <p class="hww-lead" data-kinetic="subtle" data-kinetic-priority="early" data-kinetic-speed="quick">A clear, collaborative production process that brings your creative vision to life, from the first details to the finished space.</p>
    </header>
    <ol class="hww-board" id="hww-process-board" role="list" tabindex="0" aria-label="Four production stages">
      <?php foreach ($hwwSteps as $i => [$key, $title, $copy, $alt, $duration]): $n = $i + 1; ?>
      <li class="hww-step" data-hww-step="<?= $i ?>" style="--hww-stage-duration:<?= (int)$duration ?>ms">
        <div class="hww-art">
          <span class="hww-stage-id" aria-hidden="true" data-kinetic="simple" data-kinetic-priority="early" data-kinetic-speed="quick">A<?= $n ?></span>
          <div class="hww-visual">
            <img class="hww-image" src="assets/media/how-we-work/a<?= $n ?>-<?= e($key) ?>.webp" width="960" height="720" loading="lazy" decoding="async" alt="<?= e($alt) ?>">
            <?php if ($key === 'align'): ?>
            <svg class="hww-overlay" viewBox="0 0 600 450" fill="none" aria-hidden="true" focusable="false">
              <path class="hww-dimension" d="M48 66v17m504-17v17M48 74h504M27 91h13m-13 256h13M33 91v256M48 70l7 4-7 4m504-8-7 4 7 4M29 98l4-7 4 7m-8 242 4 7 4-7"/>
              <g class="hww-scan"><path d="M48 104h504" stroke="var(--color-accent)" stroke-width="9" opacity=".14"/><path d="M48 104h504" stroke="var(--color-accent)" stroke-width="2.5"/><circle cx="48" cy="104" r="4" fill="var(--color-accent)"/><circle cx="552" cy="104" r="4" fill="var(--color-accent)"/></g>
            </svg>
            <?php elseif ($key === 'engineer'): ?>
            <svg class="hww-overlay" viewBox="0 0 600 450" fill="none" aria-hidden="true" focusable="false">
              <g class="hww-probe hww-probe-1">
                <circle cx="144" cy="218" r="18"/>
                <circle cx="144" cy="218" r="4" fill="currentColor"/>
                <path d="M144 200V156H122"/>
                <g class="hww-callout" transform="translate(42 116)">
                  <rect width="112" height="40" rx="4"/>
                  <text x="12" y="26">BACKER</text>
                </g>
              </g>
              <g class="hww-probe hww-probe-2">
                <circle cx="226" cy="194" r="18"/>
                <circle cx="226" cy="194" r="4" fill="currentColor"/>
                <path d="M226 176V122H250"/>
                <g class="hww-callout" transform="translate(172 82)">
                  <rect width="146" height="40" rx="4"/>
                  <text x="12" y="26">MOUNT RAIL</text>
                </g>
              </g>
              <g class="hww-probe hww-probe-3">
                <circle cx="332" cy="183" r="18"/>
                <circle cx="332" cy="183" r="4" fill="currentColor"/>
                <path d="M332 165V120H380"/>
                <g class="hww-callout" transform="translate(326 80)">
                  <rect width="142" height="40" rx="4"/>
                  <text x="12" y="26">CORE PANEL</text>
                </g>
              </g>
              <g class="hww-probe hww-probe-4">
                <circle cx="488" cy="196" r="18"/>
                <circle cx="488" cy="196" r="4" fill="currentColor"/>
                <path d="M488 178V156H500"/>
                <g class="hww-callout" transform="translate(398 116)">
                  <rect width="172" height="40" rx="4"/>
                  <text x="12" y="26">PRINTED FACE</text>
                </g>
              </g>
            </svg>
            <?php elseif ($key === 'produce'): ?>
              <?php foreach (['sage','paper','red'] as $swatch): ?>
              <img class="hww-swatch hww-swatch-<?= e($swatch) ?>" src="assets/media/how-we-work/a3-<?= e($swatch) ?>.webp" width="960" height="720" loading="lazy" decoding="async" alt="" aria-hidden="true">
              <?php endforeach; ?>
              <div class="hww-caption-strip" aria-hidden="true">
                <span class="hww-caption hww-caption-sage">Sage</span>
                <span class="hww-caption hww-caption-paper">Paper</span>
                <span class="hww-caption hww-caption-red">Accent</span>
              </div>
              <svg class="hww-overlay" viewBox="0 0 600 450" fill="none" aria-hidden="true" focusable="false"><g class="hww-qc" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="516" y="373" width="29" height="29" rx="6"/><path d="m522 387 6 6 11-13"/></g></svg>
            <?php else: ?>
            <svg class="hww-overlay" viewBox="0 0 600 450" fill="none" aria-hidden="true" focusable="false">
              <g class="hww-light" stroke="#fff1cd" stroke-linecap="round">
                <path class="hww-light-base" d="M38 121 559 43M206 111 503 69"/>
                <path class="hww-led-sweep" pathLength="100" d="M38 121 559 43"/>
                <path class="hww-led-sweep hww-led-sweep-secondary" pathLength="100" d="M206 111 503 69"/>
              </g>
              <g class="hww-delivery" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path class="hww-install-outline" pathLength="100" d="M252 156H474V263H252Z"/>
                <path class="hww-install-corner hww-install-corner-1" pathLength="100" d="M252 180V156H276"/>
                <path class="hww-install-corner hww-install-corner-2" pathLength="100" d="M450 156H474V180"/>
                <path class="hww-install-corner hww-install-corner-3" pathLength="100" d="M252 239V263H276"/>
                <path class="hww-install-corner hww-install-corner-4" pathLength="100" d="M450 263H474V239"/>
                <path class="hww-install-dimension" d="M260 280H466M260 274V286M466 274V286"/>
                <path class="hww-install-level" pathLength="100" d="M252 210H474"/>
                <circle class="hww-install-target" cx="474" cy="210" r="9"/>
                <circle class="hww-install-target-core" cx="474" cy="210" r="2.5"/>
                <g class="hww-install-stamp">
                  <rect x="416" y="300" width="132" height="30" rx="4"/>
                  <path class="hww-install-check" pathLength="100" d="M428 315L433 320L442 308"/>
                  <text x="449" y="319">INSTALLED</text>
                </g>
              </g>
            </svg>
            <?php endif; ?>
          </div>
          <div class="hww-rail" aria-hidden="true"><span></span></div>
        </div>
        <div class="hww-copy">
          <h3 data-kinetic="simple" data-kinetic-priority="early" data-kinetic-speed="quick"><span class="hww-number" aria-hidden="true"><?= str_pad((string)$n,2,'0',STR_PAD_LEFT) ?></span><?= e($title) ?></h3>
          <p data-kinetic="simple" data-kinetic-priority="early" data-kinetic-speed="quick" data-kinetic-delay="35"><?= e($copy) ?></p>
        </div>
      </li>
      <?php endforeach; ?>
    </ol>
    <nav class="hww-scroll-nav" aria-label="Explore production stages" hidden>
      <div class="hww-scroll-meta" aria-live="polite" aria-atomic="true">
        <p class="hww-scroll-current" data-hww-current>Align</p>
        <span class="hww-scroll-count" data-hww-count>01 / 04</span>
      </div>
      <div class="hww-scroll-segments" role="group" aria-label="Choose a stage">
        <?php foreach ($hwwSteps as $i => $stage): ?>
        <button type="button" data-hww-go="<?= $i ?>" aria-label="Stage <?= $i + 1 ?>: <?= e($stage[1]) ?>" aria-controls="hww-process-board"<?= $i === 0 ? ' aria-current="step" data-hww-reached' : '' ?>></button>
        <?php endforeach; ?>
      </div>
      <div class="hww-scroll-footer">
        <span class="hww-scroll-hint"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 12h18M7 8l-4 4 4 4m10-8 4 4-4 4"/></svg>Explore our process</span>
        <div class="hww-scroll-arrows">
          <button class="hww-scroll-arrow" type="button" data-hww-prev aria-label="Previous stage" aria-controls="hww-process-board" disabled><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19 12H5m7-7-7 7 7 7"/></svg></button>
          <button class="hww-scroll-arrow" type="button" data-hww-next aria-label="Next stage" aria-controls="hww-process-board"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12h14m-7-7 7 7-7 7"/></svg></button>
        </div>
      </div>
    </nav>
  </div>
</section>
