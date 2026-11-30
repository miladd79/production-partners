import { createPerformanceMonitor } from './performance-monitor.js';
import { HERO_MOTION } from './hero-motion-config.js';
import { createProfileController, hasFiniteAnimation, profileSafety, PROFILE_QUIET_MS } from './adaptive-performance.js';
import { ORIGINAL_RENDERING_PROFILE, RENDERING_PROFILES } from './performance-config.js';

export function initPerformanceInspector(hero) {
  const dialog = document.querySelector('#project-dialog');
  const metrics = [...document.querySelectorAll('[data-wp-metric]')];
  const video = hero.videoEl;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const root = document.documentElement;
  const compact = matchMedia('(max-width:800px)');
  const blurTargets = [
    [hero.work, '--pp-gallery-blur', 'galleryDesktop', 'galleryMobile'],
    [hero.beyondShell, '--pp-entry-blur', 'entryDesktop', 'entryMobile']
  ];
  let scroll = window.scrollY;
  let origin = hero.track.getBoundingClientRect().top + scroll;
  let lastScroll = -Infinity;
  let lastResize = -Infinity;
  let calibration = false;
  let safeTimer = null;

  function state(now) {
    const offset = scroll - origin;
    const gallery = offset - hero.distance;
    const portfolio = !dialog?.open ? 'closed' : dialog.hasAttribute('data-closing') ? 'closing' :
      dialog.hasAttribute('data-opening') ? 'opening' : 'open';
    return {
      progress: hero.progress,
      motion: hero.motion,
      motionMode: hero.mode,
      target: hero.stageScroll?.target ?? null,
      direction: hero.stageScroll?.transitionDirection ?? 0,
      pixelTolerance: 1 / Math.max(1, hero.distance),
      layered: gallery > 1 && gallery <= hero.galleryOverlap + 1,
      pastGallery: gallery > hero.galleryOverlap + 1,
      scrolling: now - lastScroll < 140,
      playing: Boolean(video && !video.paused && !video.ended && video.readyState >= 2),
      portfolio,
      kpi: metrics.some(card => card.dataset.countState === 'running'),
      reducedMotion: hero.reduce.matches,
      calibration,
      profile: profiles.active
    };
  }

  function safePoint() {
    const now = performance.now();
    const current = state(now);
    const panels = hero.livePanels;
    const blocked = profileSafety({
      ...current, hidden: document.hidden, modal: current.portfolio !== 'closed' || root.hasAttribute('data-portfolio-open'),
      queued: hero.stageScroll?.pendingStage, liveCanvas: Boolean(panels?.faceMask || panels?.running),
      moving: hero._refreshing || Boolean(hero.refreshRaf) || window.scrollY !== scroll ||
        now - Math.max(lastScroll, lastResize) < PROFILE_QUIET_MS,
      layered: current.layered || hero._galleryDepth > 0
    });
    if (blocked !== 'safe') return blocked;
    return current.kpi || window.__PP_ENTRANCE__ === 'running' || root.hasAttribute('data-theme-changing') || hasFiniteAnimation(document)
      ? 'active-animation' : 'safe';
  }

  const profiles = createProfileController({
    readSafety: safePoint,
    now: () => performance.now(),
    apply(profile) {
      if (hero.livePanels && !hero.livePanels.setResolutionScale(profile.canvasScale)) return false;
      for (const [element, name, desktop, mobile] of blurTargets) {
        if (!element) continue;
        for (const [suffix, key] of [['desktop', desktop], ['mobile', mobile]]) {
          const property = `${name}-${suffix}`;
          if (profile === RENDERING_PROFILES.ultra) element.style.removeProperty(property);
          else element.style.setProperty(property, `${profile[key]}px`);
        }
      }
      return true;
    }
  });

  const monitor = createPerformanceMonitor({ readState: state, document, LongTaskObserver: window.PerformanceObserver,
    clock: {
      request: cb => requestAnimationFrame(cb), cancel: id => cancelAnimationFrame(id), now: () => performance.now()
    }
  });

  function reconcile() {
    clearTimeout(safeTimer);
    safeTimer = null;
    const before = profiles.active;
    const reason = profiles.check();
    if (profiles.active !== before) monitor.changeProfile(profiles.active);
    const current = state(performance.now());
    const potential = !document.hidden && current.motion && current.progress >= .999 && !current.layered &&
      !current.pastGallery && current.target === null && current.portfolio === 'closed' && !current.playing;
    const calibrationReason = potential ? safePoint() : null;
    calibration = calibrationReason === 'safe';
    monitor.wake();
    if ([reason, calibrationReason].some(blocker => blocker === 'scroll-or-resize' || blocker === 'active-animation')) {
      safeTimer = setTimeout(reconcile, PROFILE_QUIET_MS);
    }
  }

  function deferCheck() {
    calibration = false;
    monitor.wake();
    clearTimeout(safeTimer);
    safeTimer = setTimeout(reconcile, PROFILE_QUIET_MS);
  }

  function diagnostics() {
    const { progress, motion, motionMode, target, portfolio, reducedMotion, layered, pastGallery } = state(performance.now());
    const { split, morph } = HERO_MOTION.stages;
    const stage = !motion ? 'static' : pastGallery ? 'after-gallery' : layered ? 'layered' : progress >= .999 ? 'gallery' :
      progress >= morph[0] ? 'gallery-morph' : progress >= split[1] ? 'cards' : progress >= split[0] ? 'split' : 'fullscreen';
    const quality = video?.getVideoPlaybackQuality?.();
    const panels = hero.livePanels;
    const size = canvas => canvas ? { width: canvas.width, height: canvas.height } : null;
    const rendering = profiles.snapshot();
    const profile = RENDERING_PROFILES[rendering.active];
    const filter = element => element ? getComputedStyle(element).filter : null;
    return {
      rendering: {
        ...rendering, settings: profile, compact: compact.matches,
        blur: {
          galleryMaxPx: compact.matches ? profile.galleryMobile : profile.galleryDesktop,
          entryMaxPx: compact.matches ? profile.entryMobile : profile.entryDesktop,
          galleryFilter: filter(hero.work), entryFilter: filter(hero.beyondShell)
        }
      },
      hero: { stage, progress, motionMode, transitionTarget: target, portfolio, reducedMotion },
      video: quality ? {
        paused: video.paused, total: quality.totalVideoFrames, dropped: quality.droppedVideoFrames,
        presentedEstimate: Math.max(0, quality.totalVideoFrames - quality.droppedVideoFrames)
      } : null,
      canvas: panels ? {
        master: size(panels.master), panels: panels.canvases.map(size), draws: panels.drawCount,
        masterDraws: panels.masterDrawCount, panelDraws: panels.panelDrawCount,
        allocations: panels.resizeCount, running: panels.running, scale: panels.resolutionScale,
        awaitingPaint: panels.slices.length === 0
      } : null
    };
  }

  addEventListener('scroll', () => {
    scroll = window.scrollY;
    lastScroll = performance.now();
    deferCheck();
  }, { ...options, passive: true });
  addEventListener('resize', () => {
    scroll = window.scrollY;
    origin = hero.track.getBoundingClientRect().top + scroll;
    lastResize = performance.now();
    deferCheck();
  }, { ...options, passive: true });
  window.visualViewport?.addEventListener('resize', () => {
    lastResize = performance.now();
    deferCheck();
  }, options);
  window.visualViewport?.addEventListener('scroll', () => {
    lastScroll = performance.now();
    deferCheck();
  }, options);
  const observer = new MutationObserver(deferCheck);
  observer.observe(hero.track, { attributeFilter: ['data-stage-scroll', 'data-motion-mode'] });
  if (dialog) observer.observe(dialog, { attributeFilter: ['open', 'data-opening', 'data-closing'] });
  observer.observe(root, { attributeFilter: ['data-portfolio-open', 'data-motion', 'data-theme', 'data-theme-changing'] });
  for (const card of metrics) observer.observe(card, { attributeFilter: ['data-count-state'] });
  for (const event of ['playing', 'pause', 'ended', 'emptied']) video?.addEventListener(event, deferCheck, options);
  hero.reduce.addEventListener('change', deferCheck, options);

  const inspector = document.createElement('aside');
  inspector.id = 'pp-debug-overlay';
  inspector.setAttribute('data-performance-inspector', '');
  inspector.setAttribute('aria-label', 'Performance Inspector');
  inspector.innerHTML = `<div class="pp-debug-head">
    <strong>Performance Inspector</strong>
    <button type="button" data-perf="pause">Pause</button>
    <button type="button" data-perf="reset">Reset</button>
    <button type="button" data-perf="export">Export JSON</button>
    <button type="button" data-perf="toggle" aria-expanded="true">Minimise</button>
  </div><div class="pp-profile-controls" role="group" aria-label="Rendering quality">
    ${Object.entries(RENDERING_PROFILES).map(([id, profile]) =>
      `<button type="button" data-profile="${id}" aria-pressed="${id === ORIGINAL_RENDERING_PROFILE}">${profile.label}</button>`
    ).join('')}
    <button type="button" data-profile-restore>Restore Original Quality</button>
  </div><pre class="pp-debug-body"></pre>`;
  document.body.append(inspector);
  const body = inspector.querySelector('pre');
  const profileButtons = [...inspector.querySelectorAll('[data-profile]')];
  const pause = inspector.querySelector('[data-perf="pause"]');
  let paused = false;
  let timer = null;
  let uiUpdates = 0;
  let uiWorkMs = 0;
  let lastUiUpdate = -Infinity;

  const ms = value => `${value.toFixed(1)} ms`;
  function describe(frames) {
    if (!frames) return 'No intervals';
    const late = frames.lateRatio === null ? 'late ratio unavailable' : `${(frames.lateRatio * 100).toFixed(1)}% late`;
    return `${frames.samples} intervals · median ${ms(frames.medianMs)} · P95 ${ms(frames.p95Ms)} · ${late}`;
  }

  function render() {
    const begun = performance.now();
    if (begun - lastUiUpdate < 500) return;
    lastUiUpdate = begun;
    const report = monitor.report({ historyLimit: 5 });
    const { hero, video, canvas, rendering } = diagnostics();
    const baseline = report.estimatedFrameIntervalMs;
    const current = report.live || report.summaries[report.stage]?.frames;
    const lines = [
      `${paused ? 'Paused' : report.sampling ? 'Sampling' : 'Waiting'} · ${report.stage || 'Inactive'}`,
      `${hero.motionMode} · progress ${hero.progress.toFixed(3)} · transition ${hero.transitionTarget ?? 'none'}`,
      `Dialog ${hero.portfolio} · reduced motion ${hero.reducedMotion ? 'on' : 'off'}`,
      baseline === null ? `RAF calibration ${report.calibration.confidence}` : `Observed low-load RAF interval ${ms(baseline)}`,
      describe(current),
      `Requested ${rendering.requested} | active ${rendering.active} | pending ${rendering.pending ?? 'none'}`,
      `Safe point ${rendering.safePoint}`,
      `Blur maxima gallery ${rendering.blur.galleryMaxPx}px / entry ${rendering.blur.entryMaxPx}px`,
      `Current filters gallery ${rendering.blur.galleryFilter} / entry ${rendering.blur.entryFilter}`
    ];
    if (current) lines.push(`Callback rate ${current.callbackRateHz.toFixed(1)}/s · worst ${current.worstMs.map(ms).join(', ')}`);
    if (video) lines.push(`Video ${video.paused ? 'paused' : 'playing'} · presented ~${video.presentedEstimate} · ${video.dropped} dropped`);
    if (canvas?.master) lines.push(`Canvas ${canvas.master.width}×${canvas.master.height} · ${canvas.draws} draws · ${canvas.allocations} allocations`);
    if (canvas) lines.push(`Scale ${canvas.scale.toFixed(2)}${canvas.awaitingPaint ? ' (allocation on next visible paint)' : ''}`,
      `Panel backing ${canvas.panels.map(panel => panel ? `${panel.width}×${panel.height}` : '—').join(' / ')}`);
    lines.push(`Long tasks ${report.longTasksSupported ? report.longTasks.length : 'unavailable'} (recent samples)`, '', 'Stage summaries');
    for (const [profile, measurement] of Object.entries(report.profiles)) {
      lines.push(`[${profile}] RAF calibration ${measurement.calibration.confidence}`);
      for (const [stage, item] of Object.entries(measurement.summaries)) {
        if (item.frames) lines.push(`${stage} · ${describe(item.frames)}`);
      }
    }
    if (report.history.length) {
      lines.push('', 'Recent windows');
      for (const item of report.history) lines.push(`${item.stage} · ${describe(item.frames)}`);
    }
    if (rendering.history.length) {
      lines.push('', 'Profile history');
      for (const item of rendering.history.slice(-6)) {
        lines.push(`${ms(item.atMs)} · ${item.event} ${item.requested}${item.reason ? ` · ${item.reason}` : ''}`);
      }
    }
    for (const button of profileButtons) {
      const pressed = String(button.dataset.profile === rendering.active);
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
    }
    const output = lines.join('\n');
    if (body.textContent !== output) body.textContent = output;
    uiUpdates++;
    uiWorkMs += performance.now() - begun;
  }

  function syncUi() {
    clearInterval(timer);
    timer = null;
    if (document.hidden || inspector.classList.contains('is-collapsed')) return;
    render();
    timer = setInterval(render, 510);
  }

  inspector.addEventListener('click', event => {
    const profileControl = event.target.closest('[data-profile], [data-profile-restore]');
    if (profileControl) {
      const before = profiles.active;
      profiles.request(profileControl.dataset.profile ?? ORIGINAL_RENDERING_PROFILE);
      if (profiles.active !== before) monitor.changeProfile(profiles.active);
      reconcile();
      return;
    }
    const control = event.target.closest('[data-perf]');
    switch (control?.dataset.perf) {
      case 'pause':
        paused = !paused;
        if (paused) monitor.pause(); else monitor.resume();
        pause.textContent = paused ? 'Resume' : 'Pause';
        syncUi();
        break;
      case 'reset':
        monitor.reset();
        uiUpdates = 0;
        uiWorkMs = 0;
        syncUi();
        break;
      case 'export': {
        const json = JSON.stringify({ ...monitor.report(), ...diagnostics(), inspector: { uiUpdates, uiWorkMs } }, null, 2);
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'production-partners-performance.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        break;
      }
      case 'toggle': {
        const collapsed = inspector.classList.toggle('is-collapsed');
        control.setAttribute('aria-expanded', String(!collapsed));
        control.textContent = collapsed ? 'Expand' : 'Minimise';
        syncUi();
        break;
      }
    }
  }, options);

  document.addEventListener('visibilitychange', () => { syncUi(); deferCheck(); }, options);
  monitor.resume();
  reconcile();
  syncUi();
  return {
    destroy() {
      monitor.destroy();
      observer.disconnect();
      listeners.abort();
      clearInterval(timer);
      clearTimeout(safeTimer);
      inspector.remove();
    }
  };
}
