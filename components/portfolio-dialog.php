<script type="application/json" id="portfolio-data"><?= json_encode(array_map(static fn($p) => array_intersect_key($p, array_flip(['slug','title','description','tags','images','url','placeholder'])), $projects), JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?></script>
<dialog id="project-dialog" class="project-dialog portfolio-dialog" aria-labelledby="dialog-title">
  <div class="portfolio-shell" data-view="overview">
    <div class="portfolio-grab" aria-hidden="true"><span></span></div>
    <header class="portfolio-toolbar">
      <div class="portfolio-kicker"><span></span>PORTFOLIO EXPLORER</div>
      <div class="portfolio-modes" role="group" aria-label="Gallery view">
        <button type="button" data-portfolio-mode="overview" aria-pressed="true"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2"/><path d="M11 4v12"/></svg>Overview</button>
        <button type="button" data-portfolio-mode="collection" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="5" height="5" rx="1"/><rect x="12" y="3" width="5" height="5" rx="1"/><rect x="3" y="12" width="5" height="5" rx="1"/><rect x="12" y="12" width="5" height="5" rx="1"/></svg>Collection</button>
        <button type="button" data-portfolio-mode="immersive" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 3H3v5m9-5h5v5M3 12v5h5m9-5v5h-5"/></svg>Immersive</button>
      </div>
      <button type="button" class="dialog-close" aria-label="Close portfolio" autofocus><?= pp_icon('close', ['size'=>'22','decorative'=>true]) ?></button>
    </header>
    <div class="portfolio-body">
      <div class="portfolio-layout">
        <div class="portfolio-visual">
          <div class="portfolio-stage" aria-label="Project photographs">
            <div class="portfolio-image-space"><img id="dialog-image" alt="" decoding="async" draggable="false"><img class="portfolio-incoming" alt="" aria-hidden="true" decoding="async" draggable="false"></div>
            <div class="portfolio-empty" hidden><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 12h34v24H7zM7 32l10-10 9 8 6-6 9 8"/><circle cx="32" cy="18" r="3"/></svg><span>Project photography coming soon.</span></div>
            <button type="button" class="portfolio-expand" aria-label="View larger photograph" title="View larger photograph"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 3H3v5m9-5h5v5M3 12v5h5m9-5v5h-5"/></svg></button>
            <button type="button" class="portfolio-zoom" aria-pressed="false" aria-label="Zoom photograph" hidden><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5"/><path d="M12 12l5 5M6 8.5h5m-2.5-2.5v5"/></svg><span>Zoom</span></button>
          </div>
          <div class="portfolio-navigation">
            <div class="portfolio-thumbs" role="group" aria-label="Choose photograph"></div>
            <div class="portfolio-paging"><button type="button" data-portfolio-step="-1" aria-label="Previous photograph">&#8592;</button><span class="portfolio-count" aria-live="polite">00 / 00</span><button type="button" data-portfolio-step="1" aria-label="Next photograph">&#8594;</button></div>
          </div>
        </div>
        <div class="dialog-copy portfolio-copy">
          <span class="portfolio-detail-label">CUSTOM APPLICATIONS</span>
          <h2 id="dialog-title"></h2>
          <p id="dialog-note"></p>
          <ul class="portfolio-tags" aria-label="Related capabilities"></ul>
          <a class="portfolio-contact" href="<?= e($site['contact']) ?>">Discuss your project <?= pp_icon('arrow-diagonal', ['size'=>'16','decorative'=>true]) ?></a>
        </div>
      </div>
      <div class="portfolio-collection" hidden aria-label="Photograph collection"></div>
    </div>
  </div>
</dialog>
