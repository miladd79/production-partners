<?php
$hwwSteps = [
    ['align', 'Align', 'Review your design, project scope, site conditions and timeline.', 'Concept illustration of a front elevation with green slats and an iasidea. sign.', 3000],
    ['engineer', 'Engineer', 'Confirm materials, specifications and production details.', 'Concept illustration of the exploded signage assembly, from backing to finished panel.', 4000],
    ['produce', 'Produce', 'Print, fabricate and quality-check the approved design.', 'Concept illustration of a fabricated signage panel and three material samples.', 3000],
    ['deliver', 'Deliver', 'Coordinate delivery and professional on-site installation.', 'Concept rendering of the signage installed in a reception area with architectural lighting.', 4000],
];
?>
<section class="hww" id="how-we-work" aria-labelledby="hww-title">
  <div class="hww-shell">
    <header class="hww-intro">
      <p class="hww-eyebrow" data-kinetic="subtle" data-kinetic-priority="early" data-kinetic-speed="quick"><span aria-hidden="true"></span>How we work</p>
      <h2 id="hww-title" class="hww-title"><span data-kinetic="line-stack" data-kinetic-priority="early" data-kinetic-speed="quick">From concept.</span><span data-kinetic="line-stack" data-kinetic-priority="early" data-kinetic-speed="quick">To completion.</span></h2>
      <p class="hww-lead" data-kinetic="subtle" data-kinetic-priority="early" data-kinetic-speed="quick">A clear path from your design files to the finished installation.</p>
    </header>
    <ol class="hww-board" role="list">
      <?php foreach ($hwwSteps as $i => [$key, $title, $copy, $alt, $duration]): $n = $i + 1; ?>
      <li class="hww-step" data-hww-step="<?= $i ?>" style="--hww-stage-duration:<?= (int)$duration ?>ms">
        <div class="hww-art">
          <span class="hww-stage-id" aria-hidden="true">A<?= $n ?></span>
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
                <path d="M144 200V144H112"/>
                <g class="hww-callout" transform="translate(42 122)">
                  <rect width="92" height="26" rx="13"/>
                  <text x="13" y="17">Backer</text>
                </g>
              </g>
              <g class="hww-probe hww-probe-2">
                <circle cx="226" cy="194" r="18"/>
                <circle cx="226" cy="194" r="4" fill="currentColor"/>
                <path d="M226 176V120H245"/>
                <g class="hww-callout" transform="translate(206 94)">
                  <rect width="112" height="26" rx="13"/>
                  <text x="13" y="17">Mount rail</text>
                </g>
              </g>
              <g class="hww-probe hww-probe-3">
                <circle cx="332" cy="183" r="18"/>
                <circle cx="332" cy="183" r="4" fill="currentColor"/>
                <path d="M332 165V114H373"/>
                <g class="hww-callout" transform="translate(320 88)">
                  <rect width="106" height="26" rx="13"/>
                  <text x="13" y="17">Core panel</text>
                </g>
              </g>
              <g class="hww-probe hww-probe-4">
                <circle cx="488" cy="196" r="18"/>
                <circle cx="488" cy="196" r="4" fill="currentColor"/>
                <path d="M488 178V132H524"/>
                <g class="hww-callout" transform="translate(432 106)">
                  <rect width="122" height="26" rx="13"/>
                  <text x="13" y="17">Printed face</text>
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
              <g class="hww-light" stroke="#fff1cd" stroke-linecap="round"><path d="M38 121 559 43M206 111 503 69" stroke-width="10" opacity=".15"/><path d="M38 121 559 43M206 111 503 69" stroke-width="3" opacity=".65"/></g>
              <g class="hww-sign" fill="none" stroke="#fff1cd" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="252" y="157" width="222" height="106" rx="3" stroke-width="1.1" stroke-dasharray="4 5" opacity=".48"/>
                <path d="M252 176V157H271M455 157H474V176M252 244V263H271M455 263H474V244" stroke-width="3" opacity=".9"/>
                <path d="M267 274H459" stroke-width="2.2" opacity=".72"/>
              </g>
            </svg>
            <?php endif; ?>
          </div>
          <div class="hww-rail" aria-hidden="true"><span></span></div>
        </div>
        <div class="hww-copy">
          <h3><span class="hww-number" aria-hidden="true"><?= str_pad((string)$n,2,'0',STR_PAD_LEFT) ?></span><?= e($title) ?></h3>
          <p><?= e($copy) ?></p>
        </div>
      </li>
      <?php endforeach; ?>
    </ol>
  </div>
</section>
