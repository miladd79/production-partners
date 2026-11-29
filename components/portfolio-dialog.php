<script type="application/json" id="portfolio-data"><?= json_encode(array_map(static fn($p) => array_intersect_key($p, array_flip(['slug','title','description','tags','images','url','placeholder'])), $projects), JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?></script>
<dialog id="project-dialog" class="project-dialog portfolio-dialog" aria-labelledby="dialog-title">
  <div class="portfolio-shell">
    <div class="portfolio-grab" aria-hidden="true"><span></span></div>
    <header class="portfolio-toolbar">
      <div class="portfolio-kicker"><span></span>PORTFOLIO EXPLORER</div>
      <button type="button" class="dialog-close" aria-label="Close portfolio" autofocus><?= pp_icon('close', ['size'=>'22','decorative'=>true]) ?></button>
    </header>
    <div class="portfolio-body">
      <div class="portfolio-layout">
        <div class="portfolio-visual">
          <div class="portfolio-stage" aria-label="Project photographs">
            <div class="portfolio-image-space" tabindex="0" aria-label="Photograph, use plus or minus to zoom">
              <img id="dialog-image" alt="" decoding="async" draggable="false"><img class="portfolio-incoming" alt="" aria-hidden="true" decoding="async" draggable="false">
              <button type="button" class="portfolio-zoom" aria-pressed="false" aria-label="Zoom photograph" hidden><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5"/><path d="M12 12l5 5M6 8.5h5"/><path class="portfolio-zoom-plus" d="M8.5 6v5"/></svg><span>Zoom</span></button>
            </div>
            <div class="portfolio-empty" hidden><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 12h34v24H7zM7 32l10-10 9 8 6-6 9 8"/><circle cx="32" cy="18" r="3"/></svg><span>Project photography coming soon.</span></div>
          </div>
          <div class="portfolio-navigation">
            <div class="portfolio-thumbs" role="group" aria-label="Choose photograph"></div>
            <div class="portfolio-paging"><button type="button" data-portfolio-step="-1" aria-label="Previous photograph"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg></button><span class="portfolio-count" aria-live="polite">00 / 00</span><button type="button" data-portfolio-step="1" aria-label="Next photograph"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></button></div>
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
    </div>
  </div>
</dialog>
