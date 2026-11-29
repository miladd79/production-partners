/** Development-only overlay. Activated via ?debug=1 on loopback hosts. */

function isLoopbackHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
}

function stageFromProgress(p) {
  if (p == null || Number.isNaN(p)) return 'n/a';
  if (p < 0.003) return '0 native colour video';
  if (p < 0.13) return '1 typography exit';
  if (p < 0.35) return '2 panel split';
  if (p < 0.70) return '3 panel rotate';
  if (p < 0.999) return '4 portfolio morph';
  return '5 final grid';
}

function supportSticky() {
  return CSS.supports('position', 'sticky') || CSS.supports('position', '-webkit-sticky');
}

export function initDebugOverlay(hero) {
  const params = new URLSearchParams(location.search);
  if (params.get('debug') !== '1' || !isLoopbackHost(location.hostname)) return null;

  const store = window.__PP_DEBUG__ || (window.__PP_DEBUG__ = {
    boot: Date.now(),
    errors: [],
    rejections: [],
    csp: [],
    failed: [],
    notes: []
  });

  const originalFetch = window.fetch;
  if (originalFetch && !store._patchedFetch) {
    store._patchedFetch = true;
    window.fetch = function patchedFetch() {
      return originalFetch.apply(this, arguments).then((response) => {
        if (!response.ok) {
          store.failed.push({ url: String(arguments[0]), status: response.status, at: Date.now() });
        }
        return response;
      });
    };
  }

  const root = document.createElement('aside');
  root.id = 'pp-debug-overlay';
  root.setAttribute('data-pp-debug', '1');
  root.innerHTML = `
    <div class="pp-debug-head">
      <strong>PP Debug</strong>
      <button type="button" class="pp-debug-copy">Copy report</button>
      <button type="button" class="pp-debug-toggle" aria-expanded="true">Minimise</button>
    </div>
    <pre class="pp-debug-body"></pre>
  `;
  document.body.append(root);

  const body = root.querySelector('.pp-debug-body');
  const copyBtn = root.querySelector('.pp-debug-copy');
  const toggleBtn = root.querySelector('.pp-debug-toggle');
  let collapsed = false;

  toggleBtn.addEventListener('click', () => {
    collapsed = !collapsed;
    root.classList.toggle('is-collapsed', collapsed);
    toggleBtn.textContent = collapsed ? 'Expand' : 'Minimise';
    toggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  });

  function snapshot() {
    const vv = window.visualViewport;
    const status = hero?.getDiagnostics?.() || {};
    const loaded = {
      gsap: typeof window.gsap,
      ScrollTrigger: typeof window.ScrollTrigger,
      module: true,
      hero: Boolean(hero)
    };
    return {
      browser: navigator.userAgent,
      layoutViewport: status.layoutViewport || {
        width: document.documentElement.clientWidth,
        height: document.documentElement.clientHeight
      },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      visualViewport: vv
        ? { width: vv.width, height: vv.height, scale: vv.scale, offsetTop: vv.offsetTop }
        : null,
      devicePixelRatio: window.devicePixelRatio,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      jsInit: document.body.classList.contains('js'),
      heroInit: Boolean(hero),
      motionMode: status.mode || document.documentElement.dataset.motionMode || 'unknown',
      motionEnabled: Boolean(status.motion),
      fallbackReason: status.fallbackReason || 'none',
      stage: status.stage || null,
      heroContent: status.heroContent || null,
      availableContentHeight: status.availableContentHeight ?? null,
      headerHeight: status.headerHeight ?? null,
      portfolioAvailableHeight: status.portfolioAvailableHeight ?? null,
      scrollTrackHeight: status.scrollTrackHeight ?? null,
      scrollDistance: status.scrollDistance ?? null,
      headlineFontSize: status.headlineFontSize || null,
      cssBreakpoint: status.cssBreakpoint || null,
      warnings: status.warnings || [],
      gsap: loaded.gsap,
      scrollTrigger: loaded.ScrollTrigger,
      canvas: Boolean(document.createElement('canvas').getContext('2d')),
      css3d: CSS.supports('transform-style', 'preserve-3d'),
      sticky: supportSticky(),
      scrollY: window.scrollY,
      progress: status.progress ?? null,
      animationStage: stageFromProgress(status.progress),
      driver: status.driver || null,
      flipTiles: status.flipTiles || null,
      heroMedia: status.heroMedia || null,
      dependencies: loaded,
      failedResources: store.failed.slice(-10),
      runtimeErrors: store.errors.slice(-10),
      promiseRejections: store.rejections.slice(-10),
      cspViolations: store.csp.slice(-10),
      notes: store.notes.slice(-10)
    };
  }

  function render() {
    if (collapsed) return;
    const data = snapshot();
    body.textContent = [
      `UA: ${data.browser}`,
      `Layout viewport: ${data.layoutViewport.width}x${data.layoutViewport.height}`,
      `Inner viewport: ${data.viewport.width}x${data.viewport.height}`,
      `VisualViewport: ${data.visualViewport ? `${Math.round(data.visualViewport.width)}x${Math.round(data.visualViewport.height)} @${data.visualViewport.scale}` : 'n/a'}`,
      `Stage: ${data.stage ? `${data.stage.width}x${data.stage.height}` : 'n/a'}`,
      `Hero content: ${data.heroContent ? `${data.heroContent.width}x${data.heroContent.height}` : 'n/a'}`,
      `Available content H: ${data.availableContentHeight ?? 'n/a'}`,
      `Header H: ${data.headerHeight ?? 'n/a'}`,
      `Portfolio available H: ${data.portfolioAvailableHeight ?? 'n/a'}`,
      `Track H: ${data.scrollTrackHeight != null ? Math.round(data.scrollTrackHeight) : 'n/a'}`,
      `Scroll distance: ${data.scrollDistance ?? 'n/a'}`,
      `Headline size: ${data.headlineFontSize ?? 'n/a'}`,
      `CSS breakpoint: ${data.cssBreakpoint ?? 'n/a'}`,
      `DPR: ${data.devicePixelRatio}`,
      `Reduced motion: ${data.reducedMotion}`,
      `JS init (body.js): ${data.jsInit}`,
      `Hero controller: ${data.heroInit}`,
      `Motion mode: ${data.motionMode}`,
      `Motion enabled: ${data.motionEnabled}`,
      `Fallback reason: ${data.fallbackReason}`,
      `Warnings: ${data.warnings.length}`,
      ...data.warnings.map((w) => `  - ${w}`),
      `GSAP: ${data.gsap}`,
      `ScrollTrigger: ${data.scrollTrigger}`,
      `Canvas 2D: ${data.canvas}`,
      `CSS 3D: ${data.css3d}`,
      `Sticky: ${data.sticky}`,
      `ScrollY: ${Math.round(data.scrollY)}`,
      `Progress: ${data.progress ?? 'n/a'}`,
      `Stage: ${data.animationStage}`,
      `Driver: ${data.driver ?? 'n/a'}`,
      ...(() => {
        const ft = data.flipTiles;
        if (!ft) return ['Flip Tiles: disabled (native video)'];
        const md = ft.modeDiagnostics || {};
        return [
          `Flip Tiles version: ${ft.version ?? 'n/a'}`,
          `Flip engine: ${ft.engine ?? 'n/a'}`,
          `Flip status: ${ft.status ?? 'n/a'}`,
          `Flip handoff: ${ft.handoff ?? 'n/a'}`,
          `Flip interaction: ${ft.interactionEnabled}`,
          `Flip coverage: ${ft.coverage != null ? `${Math.round(ft.coverage * 100)}%` : 'n/a'}`,
          `Flip images ready: ${ft.imagesReady}`,
          `Surface ready: ${ft.surfaceReady}`,
          `Video texture: ${ft.videoTexture}`,
          `WebGL lost: ${ft.webglLost}`,
          `Tiles: ${md.tiles ?? ft.tileCount ?? 'n/a'} grid=${md.grid ? md.grid.join('x') : 'n/a'}`,
          `Tile settled/flip/queue: ${md.settled ?? 0}/${md.flipping ?? 0}/${md.queued ?? 0}`,
          `Draw calls: ${md.drawCalls ?? 'n/a'}`,
          `Flip fallback: ${ft.fallbackReason || ft.error || 'none'}`
        ];
      })(),
      ...(() => {
        const hm = data.heroMedia || status.heroMedia;
        if (!hm) return ['Hero media: n/a'];
        const v = hm.video || {};
        return [
          `Hero media mode: ${hm.mode ?? 'n/a'}`,
          `Video source: ${v.sourceKey || 'n/a'} (${v.quality || 'n/a'})`,
          `Video url: ${v.sourceUrl || 'n/a'}`,
          `Video resolution: ${v.resolution || 'n/a'}`,
          `Video time: ${v.currentTime ?? 'n/a'} / ${v.duration ?? 'n/a'}`,
          `Video status: ${v.status || 'n/a'} paused=${v.paused}`,
          `Video readyState: ${v.readyState ?? 'n/a'}`,
          `Autoplay rejected: ${v.autoplayRejected}`,
          `Decoded frame: ${v.frameReady}`,
          `Render mode: ${hm.videoRenderingMode || 'n/a'}`,
          `Poster visible: ${hm.posterVisible}`,
          `WebGL visible: ${hm.webglVisible}`,
          `Handoff state: ${hm.handoffState || 'n/a'}`,
          `Captured t: ${hm.capturedTimestamp ?? 'n/a'}`,
          `Video dropped frames: ${v.droppedFrames ?? 'n/a'} / ${v.totalFrames ?? 'n/a'}`,
          `Overlay: base=${hm.overlay?.base || 'n/a'} top=${hm.overlay?.top || 'n/a'} center=${hm.overlay?.center || 'n/a'} bottom=${hm.overlay?.bottom || 'n/a'} strength=${hm.overlay?.strength || 'n/a'}`,
          `Visible video faces: ${hm.visibleVideoFaces ?? 'n/a'}`,
          `Card angles: ${Array.isArray(hm.cardAngles) ? hm.cardAngles.map((a) => Math.round(a)).join(',') : 'n/a'}`,
          `Suspend reason: ${hm.suspendReason || 'none'}`,
          `User paused: ${hm.userPaused}`,
          `Live panels: ${hm.livePanels ? `${hm.livePanels.mode} running=${hm.livePanels.running} canvases=${hm.livePanels.activeCanvases}` : 'n/a'}`,
          `Panel UVs: ${hm.livePanels?.panelUVs ? JSON.stringify(hm.livePanels.panelUVs) : 'n/a'}`,
          `Video fallback: ${v.fallbackReason || 'none'}`
        ];
      })(),
      `Errors: ${data.runtimeErrors.length}`,
      ...data.runtimeErrors.map((e) => `  - ${e.message}`),
      `Rejections: ${data.promiseRejections.length}`,
      ...data.promiseRejections.map((e) => `  - ${e.message}`),
      `CSP violations: ${data.cspViolations.length}`,
      ...data.cspViolations.map((e) => `  - ${e.effectiveDirective || e.violatedDirective || 'csp'}: ${e.blockedURI || ''}`),
      `Failed resources: ${data.failedResources.length}`,
      ...data.failedResources.map((e) => `  - ${e.status} ${e.url}`)
    ].join('\n');
  }

  copyBtn.addEventListener('click', async () => {
    const report = JSON.stringify(snapshot(), null, 2);
    try {
      await navigator.clipboard.writeText(report);
      copyBtn.textContent = 'Copied';
      setTimeout(() => {
        copyBtn.textContent = 'Copy report';
      }, 1200);
    } catch {
      copyBtn.textContent = 'Copy failed';
      setTimeout(() => {
        copyBtn.textContent = 'Copy report';
      }, 1200);
    }
  });

  const onScroll = () => render();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  window.visualViewport?.addEventListener('resize', onScroll);
  window.visualViewport?.addEventListener('scroll', onScroll);
  const timer = setInterval(render, 250);
  render();

  return {
    destroy() {
      clearInterval(timer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      root.remove();
    }
  };
}
