<?php
$tsData = require __DIR__ . '/../config/testimonials.php';
$tsReviews = $tsData['reviews'];
$tsCount = count($tsReviews);
$tsAggregate = is_numeric($tsData['aggregate_rating']) && is_numeric($tsData['aggregate_count'])
    && $tsData['aggregate_rating'] >= 0 && $tsData['aggregate_rating'] <= 5 && $tsData['aggregate_count'] >= $tsCount;
$tsRating = $tsAggregate ? (float)$tsData['aggregate_rating'] : ($tsCount ? array_sum(array_column($tsReviews,'rating')) / $tsCount : 0);
$tsScore = number_format($tsRating, 1, '.', '');
$tsEsc = static fn($value): string => htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$tsStar = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m12 2.4 2.95 6 6.62.96-4.79 4.67 1.13 6.59L12 17.5l-5.91 3.12 1.13-6.59L2.43 9.36l6.62-.96L12 2.4Z"/></svg>';
$tsArrow = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.5 10H15.5M11 5.5l4.5 4.5L11 14.5"/><path d="M1 7.5v5" opacity=".5"/></svg>';
?>
<?php if ($tsCount): ?>
<section class="pp-ts" id="testimonials" aria-labelledby="pp-ts-title" data-ts>
  <div class="pp-ts-shell">
    <header class="pp-ts-intro">
      <p class="pp-ts-eyebrow" data-kinetic="subtle" data-kinetic-priority="early" data-kinetic-speed="quick"><span aria-hidden="true"></span>Testimonials</p>
      <h2 id="pp-ts-title" data-kinetic="line-stack" data-kinetic-priority="early">Trust, <span>earned.</span></h2>
      <div class="pp-ts-intro-copy"><p class="pp-ts-lead" data-kinetic="subtle" data-kinetic-priority="early" data-kinetic-speed="quick" data-kinetic-delay="90">Real feedback from the people who trusted us with their design, print and signage projects.</p><p class="pp-ts-source-note" data-kinetic="subtle" data-kinetic-speed="quick" data-kinetic-delay="170">Selected excerpts from Google reviews. Topics are editorial.</p></div>
      <div class="pp-ts-desktop-nav" data-ts-desktop-nav>
        <nav class="pp-ts-nav" aria-label="Browse testimonials" hidden data-ts-nav>
          <span class="pp-ts-sr-only" data-ts-range aria-live="polite" aria-atomic="true"></span>
          <div class="pp-ts-arrows"><button type="button" class="pp-ts-arrow pp-ts-prev" data-ts-prev aria-label="Previous reviews" aria-controls="pp-ts-board"><?= $tsArrow ?></button><button type="button" class="pp-ts-arrow pp-ts-next" data-ts-next aria-label="Next reviews" aria-controls="pp-ts-board"><?= $tsArrow ?></button></div>
        </nav>
      </div>
    </header>
    <div class="pp-ts-layout">
      <aside class="pp-ts-rating" aria-label="Google review summary">
        <div class="pp-ts-source"><span class="pp-ts-google" aria-hidden="true"><svg viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.25 5.47-4.75 7.16l7.73 6C44.43 38 46.98 31.83 46.98 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59a14.41 14.41 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56l7.98-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.92-5.82l-7.73-6C30.04 37.63 27.27 38.5 24 38.5c-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg></span><span data-kinetic="subtle" data-kinetic-speed="quick">Google Reviews</span></div>
        <div class="pp-ts-score-group">
          <p class="pp-ts-rating-kicker"><?= $tsAggregate ? 'Overall rating' : 'Featured review average' ?></p>
          <p class="pp-ts-score" aria-label="<?= $tsEsc($tsScore) ?> out of 5"><span data-ts-score="<?= $tsEsc($tsScore) ?>" aria-hidden="true"><?= $tsEsc($tsScore) ?></span><small aria-hidden="true">/ 5</small></p>
          <div class="pp-ts-stars pp-ts-stars-large" aria-hidden="true">
            <?php for ($i=0;$i<5;$i++): $fill=max(0,min(100,($tsRating-$i)*100)); ?>
              <span class="pp-ts-star" style="--star-i:<?= $i ?>;--star-fill:<?= $tsEsc($fill) ?>%"><span class="pp-ts-star-base"><?= $tsStar ?></span><span class="pp-ts-star-fill"><?= $tsStar ?></span></span>
            <?php endfor; ?>
          </div>
          <p class="pp-ts-count" data-kinetic="subtle" data-kinetic-speed="quick" data-kinetic-delay="90"><?= $tsAggregate ? 'Based on ' . $tsEsc((int)$tsData['aggregate_count']) . ' Google reviews' : $tsEsc($tsCount) . ' featured Google reviews' ?></p>
        </div>
        <p class="pp-ts-rating-copy" data-kinetic="subtle" data-kinetic-speed="quick" data-kinetic-delay="140">Trusted by clients for quality, responsiveness and dependable execution.</p>
        <a class="pp-ts-source-link" href="<?= $tsEsc($tsData['source_url']) ?>" target="_blank" rel="noopener noreferrer"><span data-kinetic="subtle" data-kinetic-speed="quick">View all reviews on Google</span> <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 18 18 6M7 6h11v11"/></svg></a>
        <div class="pp-ts-rating-nav" data-ts-rating-nav></div>
      </aside>
      <div class="pp-ts-reviews">
        <div class="pp-ts-board" id="pp-ts-board" aria-label="Featured client reviews" role="region">
          <?php foreach ($tsReviews as $i=>$review): ?>
          <article class="pp-ts-card" id="pp-ts-review-<?= $tsEsc($review['id']) ?>" data-ts-card>
            <div class="pp-ts-card-top"><span class="pp-ts-topic" data-ts-text style="--ts-text-delay:0ms"><?= $tsEsc($review['theme']) ?></span><span class="pp-ts-card-number" aria-hidden="true"><?= str_pad((string)($i+1),2,'0',STR_PAD_LEFT) ?></span></div>
            <div class="pp-ts-card-body"><span class="pp-ts-quote-mark" aria-hidden="true">“</span><blockquote data-ts-text style="--ts-text-delay:75ms"><?= $tsEsc($review['quote']) ?></blockquote></div>
            <div class="pp-ts-card-footer">
              <div class="pp-ts-person">
                <?php if ($review['avatar']): ?><img class="pp-ts-avatar" src="assets/media/testimonials/<?= $tsEsc($review['avatar']) ?>" width="44" height="44" alt="" decoding="async"><?php else: ?><span class="pp-ts-avatar pp-ts-initials" aria-hidden="true"><?= $tsEsc($review['initials']) ?></span><?php endif; ?>
                <div class="pp-ts-identity" data-ts-text style="--ts-text-delay:145ms"><span class="pp-ts-name"><?= $tsEsc($review['name']) ?></span><span class="pp-ts-meta"><?= $review['local_guide'] ? 'Google Local Guide' : 'Google review' ?></span></div>
              </div>
              <div class="pp-ts-small-stars" aria-label="<?= (int)$review['rating'] ?> out of 5 stars" role="img"><?php for ($j=0;$j<(int)$review['rating'];$j++) echo $tsStar; ?></div>
            </div>
          </article>
          <?php endforeach; ?>
        </div>
      </div>
    </div>
  </div>
</section>
<?php endif; ?>
