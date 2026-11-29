import { createPerformanceMonitor } from './performance-monitor.js';
import { HERO_MOTION } from './hero-motion-config.js';

export function initPerformanceInspector(hero) {
  const dialog = document.querySelector('#project-dialog');
  const metrics = [...document.querySelectorAll('[data-wp-metric]')];
  const video = hero.videoEl;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let scroll = window.scrollY;
  let origin = hero.track.getBoundingClientRect().top + scroll;
  let lastScroll = -Infinity;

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
      pixelTolerance: 1 / Math.max(1, hero.distance),
      layered: gallery > 1 && gallery <= hero.galleryOverlap + 1,
      pastGallery: gallery > hero.galleryOverlap + 1,
      scrolling: now - lastScroll < 140,
      playing: Boolean(video && !video.paused && !video.ended && video.readyState >= 2),
      portfolio,
      kpi: metrics.some(card => card.dataset.countState === 'running'),
      reducedMotion: hero.reduce.matches
    };
  }

  const monitor = createPerformanceMonitor({ readState: state, document, LongTaskObserver: window.PerformanceObserver,
    clock: {
      request: cb => requestAnimationFrame(cb), cancel: id => cancelAnimationFrame(id), now: () => performance.now()
    }
  });

  function diagnostics() {
    const { progress, motion, motionMode, target, portfolio, reducedMotion, layered, pastGallery } = state(performance.now());
    const { split, morph } = HERO_MOTION.stages;
    const stage = !motion ? 'static' : pastGallery ? 'after-gallery' : layered ? 'layered' : progress >= .999 ? 'gallery' :
      progress >= morph[0] ? 'gallery-morph' : progress >= split[1] ? 'cards' : progress >= split[0] ? 'split' : 'fullscreen';
    const quality = video?.getVideoPlaybackQuality?.();
    const panels = hero.livePanels;
    const size = canvas => canvas ? { width: canvas.width, height: canvas.height } : null;
    return {
      hero: { stage, progress, motionMode, transitionTarget: target, portfolio, reducedMotion },
      video: quality ? {
        paused: video.paused, total: quality.totalVideoFrames, dropped: quality.droppedVideoFrames,
        presentedEstimate: Math.max(0, quality.totalVideoFrames - quality.droppedVideoFrames)
      } : null,
      canvas: panels ? {
        master: size(panels.master), panels: panels.canvases.map(size), draws: panels.drawCount,
        allocations: panels.resizeCount, running: panels.running
      } : null
    };
  }

  addEventListener('scroll', () => {
    scroll = window.scrollY;
    lastScroll = performance.now();
    monitor.wake();
  }, { ...options, passive: true });
  addEventListener('resize', () => {
    scroll = window.scrollY;
    origin = hero.track.getBoundingClientRect().top + scroll;
    monitor.wake();
  }, { ...options, passive: true });
  const observer = new MutationObserver(monitor.wake);
  observer.observe(hero.track, { attributeFilter: ['data-stage-scroll', 'data-motion-mode'] });
  if (dialog) observer.observe(dialog, { attributeFilter: ['open', 'data-opening', 'data-closing'] });
  for (const card of metrics) observer.observe(card, { attributeFilter: ['data-count-state'] });
  for (const event of ['playing', 'pause', 'ended', 'emptied']) video?.addEventListener(event, monitor.wake, options);
  hero.reduce.addEventListener('change', monitor.wake, options);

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
  </div><pre class="pp-debug-body"></pre>`;
  document.body.append(inspector);
  const body = inspector.querySelector('pre');
  const pause = inspector.querySelector('[data-perf="pause"]');
  let paused = false;
  let timer = null;
  let uiUpdates = 0;
  let uiWorkMs = 0;

  const ms = value => `${value.toFixed(1)} ms`;
  function describe(frames) {
    if (!frames) return 'No intervals';
    const late = frames.lateRatio === null ? 'calibrating' : `${(frames.lateRatio * 100).toFixed(1)}% late`;
    return `${frames.samples} intervals · median ${ms(frames.medianMs)} · P95 ${ms(frames.p95Ms)} · ${late}`;
  }

  function render() {
    const begun = performance.now();
    const report = monitor.report({ historyLimit: 5 });
    const { hero, video, canvas } = diagnostics();
    const baseline = report.estimatedFrameIntervalMs;
    const current = report.live || report.summaries[report.stage]?.frames;
    const lines = [
      `${paused ? 'Paused' : report.sampling ? 'Sampling' : 'Waiting'} · ${report.stage || 'Inactive'}`,
      `${hero.motionMode} · progress ${hero.progress.toFixed(3)} · transition ${hero.transitionTarget ?? 'none'}`,
      `Dialog ${hero.portfolio} · reduced motion ${hero.reducedMotion ? 'on' : 'off'}`,
      baseline === null ? 'Estimating the RAF baseline' : `RAF baseline ~${ms(baseline)} (${(1000 / baseline).toFixed(1)} Hz)`,
      describe(current)
    ];
    if (current) lines.push(`Callback rate ${current.callbackRateHz.toFixed(1)}/s · worst ${current.worstMs.map(ms).join(', ')}`);
    if (video) lines.push(`Video ${video.paused ? 'paused' : 'playing'} · presented ~${video.presentedEstimate} · ${video.dropped} dropped`);
    if (canvas?.master) lines.push(`Canvas ${canvas.master.width}×${canvas.master.height} · ${canvas.draws} draws · ${canvas.allocations} allocations`);
    lines.push(`Long tasks ${report.longTasksSupported ? report.longTasks.length : 'unavailable'} (recent samples)`, '', 'Stage summaries');
    for (const [stage, item] of Object.entries(report.summaries)) if (item.frames) lines.push(`${stage} · ${describe(item.frames)}`);
    if (report.history.length) {
      lines.push('', 'Recent windows');
      for (const item of report.history) lines.push(`${item.stage} · ${describe(item.frames)}`);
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
    if (!paused) timer = setInterval(render, 500);
  }

  inspector.addEventListener('click', event => {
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

  document.addEventListener('visibilitychange', syncUi, options);
  monitor.resume();
  syncUi();
  return {
    destroy() {
      monitor.destroy();
      observer.disconnect();
      listeners.abort();
      clearInterval(timer);
      inspector.remove();
    }
  };
}
