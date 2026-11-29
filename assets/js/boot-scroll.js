/*!
 * Phase 01.6/01.8 — early scroll restoration, hash cleanup, entrance first-paint marker.
 * Sync in <head> (no defer/async). No eval; CSP-safe external file.
 */
(function (w) {
  'use strict';

  var doc = w.document;
  var html = doc.documentElement;

  try {
    if ('scrollRestoration' in w.history) {
      w.history.scrollRestoration = 'manual';
    }
  } catch (error) {
    /* ignore */
  }

  var loc = w.location;
  var hadHash = !!loc.hash;
  if (hadHash) {
    try {
      w.history.replaceState(w.history.state, '', loc.pathname + loc.search);
    } catch (error) {
      /* ignore */
    }
  }

  var reduce =
    w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Arm finite CSS entrance before body paints; deferred modules never restart it.
  html.classList.add('js');
  if (reduce) {
    html.setAttribute('data-entrance-state', 'complete');
  } else {
    html.setAttribute('data-entrance-state', 'running');
  }

  var settled = false;
  var userInteracted = false;

  function releaseEntrance() {
    html.setAttribute('data-entrance-state', 'complete');
    w.__PP_ENTRANCE__ = 'complete';
  }

  var api = {
    clearedHash: hadHash,
    scrollRestoration: w.history.scrollRestoration || null,
    at: Date.now(),
    userInteracted: false,
    reducedMotion: !!reduce,
    pinTop: pinTop,
    complete: function () {
      settled = true;
    },
    release: function () {
      userInteracted = true;
      api.userInteracted = true;
      settled = true;
      releaseEntrance();
    },
    releaseEntrance: releaseEntrance
  };
  w.__PP_BOOT_SCROLL__ = api;
  w.__PP_ENTRANCE__ = reduce ? 'complete' : 'running';

  function pinTop() {
    if (settled || userInteracted) return;
    w.scrollTo(0, 0);
  }

  pinTop();

  w.addEventListener(
    'DOMContentLoaded',
    function () {
      pinTop();
    },
    { once: true }
  );

  w.addEventListener('wheel', api.release, { passive: true, once: true });
  w.addEventListener('touchmove', api.release, { passive: true, once: true });
  w.addEventListener(
    'keydown',
    function (event) {
      var keys = ['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End', ' '];
      if (keys.indexOf(event.key) !== -1) api.release();
    },
    { passive: true }
  );

  w.addEventListener(
    'pageshow',
    function (event) {
      if (event.persisted) {
        api.release();
        releaseEntrance();
        return;
      }
      pinTop();
    },
    { passive: true }
  );

  // Meta fade-up is the last entrance beat (~1900ms + 800ms). Releasing on the
  // emphasis line would cut meta short after the slower cinematic timings.
  // Visible final styles remain if this event or deferred modules never run.
  doc.addEventListener('animationend', function (event) {
    if (event.animationName === 'pp-hero-fade-up' &&
        event.target.closest &&
        event.target.closest('.hero-meta')) {
      releaseEntrance();
    }
  });
  w.addEventListener('scroll', function () {
    if (w.scrollY > 8) releaseEntrance();
  }, { passive: true });
  if (w.matchMedia) {
    var mq = w.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.addEventListener) mq.addEventListener('change', function (event) {
      if (event.matches) releaseEntrance();
    });
  }
})(window);
