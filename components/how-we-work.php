<?php
$hwwSteps = [
    ['align', 'Align', 'Review your design, project scope, site conditions and timeline.', 'Concept illustration of a front elevation with green slats and an iasidea. sign.'],
    ['engineer', 'Engineer', 'Confirm materials, specifications and production details.', 'Concept illustration of the exploded signage assembly, from backing to finished panel.'],
    ['produce', 'Produce', 'Print, fabricate and quality-check the approved design.', 'Concept illustration of a fabricated signage panel and three material samples.'],
    ['deliver', 'Deliver', 'Coordinate delivery and professional on-site installation.', 'Concept rendering of the signage installed in a reception area with architectural lighting.'],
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
      <?php foreach ($hwwSteps as $i => [$key, $title, $copy, $alt]): $n = $i + 1; ?>
      <li class="hww-step" data-hww-step="<?= $i ?>">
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
              <g class="hww-probe hww-probe-1"><circle cx="180" cy="166" r="18"/><circle cx="180" cy="166" r="4" fill="currentColor"/><path d="M180 148 180 120 222 100"/></g>
              <g class="hww-probe hww-probe-2"><circle cx="334" cy="167" r="18"/><circle cx="334" cy="167" r="4" fill="currentColor"/><path d="M334 149 334 120 376 100"/></g>
              <g class="hww-probe hww-probe-3"><circle cx="503" cy="191" r="18"/><circle cx="503" cy="191" r="4" fill="currentColor"/><path d="M503 173 503 140 546 120"/></g>
            </svg>
            <?php elseif ($key === 'produce'): ?>
              <?php foreach (['sage','paper','red'] as $swatch): ?>
              <img class="hww-swatch hww-swatch-<?= e($swatch) ?>" src="assets/media/how-we-work/a3-<?= e($swatch) ?>.webp" width="960" height="720" loading="lazy" decoding="async" alt="" aria-hidden="true">
              <?php endforeach; ?>
              <svg class="hww-overlay" viewBox="0 0 600 450" fill="none" aria-hidden="true" focusable="false"><g class="hww-qc" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="516" y="373" width="29" height="29" rx="6"/><path d="m522 387 6 6 11-13"/></g></svg>
            <?php else: ?>
            <svg class="hww-overlay" viewBox="0 0 600 450" fill="none" aria-hidden="true" focusable="false"><g class="hww-light" stroke="#fff1cd" stroke-linecap="round"><path d="M38 121 559 43M206 111 503 69" stroke-width="10" opacity=".15"/><path d="M38 121 559 43M206 111 503 69" stroke-width="3" opacity=".65"/></g></svg>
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
