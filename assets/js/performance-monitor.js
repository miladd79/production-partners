import { HERO_MOTION } from './hero-motion-config.js';
import { ORIGINAL_RENDERING_PROFILE, RENDERING_PROFILES } from './performance-config.js';

const { split, morph } = HERO_MOTION.stages;
const WINDOW_MS = 2200;
const IDLE_WINDOW_MS = 1000;
export const PERFORMANCE_LIMITS = Object.freeze({ intervals: 280, history: 36, longTasks: 60 });
export const PERFORMANCE_STAGES = Object.freeze([
  'fullscreen', 'split', 'cards-idle', 'rotation', 'gallery-morph', 'gallery-idle',
  'reverse', 'layered', 'kpi', 'portfolio-opening', 'portfolio-closing', 'page-scroll'
]);

export function classifyStage(state, previous) {
  if (state.portfolio === 'opening' || state.portfolio === 'closing') return `portfolio-${state.portfolio}`;
  if (state.portfolio === 'open') return null;
  if (state.kpi) return 'kpi';
  if (!state.motion) return state.playing ? 'fullscreen' : state.scrolling ? 'page-scroll' : null;
  const p = state.progress;
  if (state.target === 4) return 'layered';
  if (state.layered) return state.scrolling ? 'layered' : null;
  if (state.pastGallery) return state.scrolling ? 'page-scroll' : null;
  if (state.target === 0 || state.target === 2 || (state.target === 1 && state.direction < 0) ||
      (state.scrolling && previous && p < previous.progress)) return 'reverse';
  if (state.target === 1) return 'split';
  if (p >= .999 && state.target === null) return 'gallery-idle';
  if (p >= morph[0] - state.pixelTolerance) return state.target === 3 || state.scrolling ? 'gallery-morph' : null;
  if (p >= split[1] - state.pixelTolerance) {
    if (state.target === 3 || (state.scrolling && p > split[1] + state.pixelTolerance)) return 'rotation';
    return state.playing ? 'cards-idle' : null;
  }
  if (p >= split[0]) return state.scrolling ? 'split' : null;
  return state.playing ? 'fullscreen' : null;
}

function quantile(sorted, q) {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

export function estimateFrameInterval(intervals) {
  if (intervals.length < 8) return null;
  // Favor the faster recurring intervals. Late callbacks should not inflate the reference.
  return quantile([...intervals].sort((a, b) => a - b), .2);
}

export function assessCalibration(intervals) {
  const observedIntervalMs = estimateFrameInterval(intervals);
  let confidence = 'insufficient';
  if (observedIntervalMs !== null) {
    const sorted = [...intervals].sort((a, b) => a - b);
    if (observedIntervalMs >= 25) confidence = 'ambiguous-slow';
    else if (quantile(sorted, .8) > observedIntervalMs * 1.2) confidence = 'variable';
    else confidence = 'observed-stable';
  }
  return {
    samples: intervals.length, confidence, observedIntervalMs,
    referenceIntervalMs: confidence === 'observed-stable' ? observedIntervalMs : null
  };
}

export function summarizeFrames(intervals, baseline) {
  if (!intervals.length) return null;
  const sorted = [...intervals].sort((a, b) => a - b);
  const total = intervals.reduce((sum, value) => sum + value, 0);
  return {
    samples: sorted.length,
    medianMs: quantile(sorted, .5),
    p95Ms: quantile(sorted, .95),
    worstMs: sorted.slice(-5).reverse(),
    callbackRateHz: 1000 * intervals.length / total,
    lateRatio: baseline === null ? null : intervals.filter(ms => ms > baseline * 1.5).length / intervals.length
  };
}

function buffer(limit) {
  let next = 0;
  const values = [];
  return {
    push(value) { values[next] = value; next = (next + 1) % limit; },
    read() { return values.length < limit ? values.slice() : [...values.slice(next), ...values.slice(0, next)]; },
    clear() { values.length = 0; next = 0; }
  };
}

export function createPerformanceMonitor({ readState, clock, document, LongTaskObserver }) {
  const profileData = Object.fromEntries(Object.keys(RENDERING_PROFILES).map(profile => [profile, {
    calibration: buffer(PERFORMANCE_LIMITS.intervals),
    history: buffer(PERFORMANCE_LIMITS.history),
    longTasks: buffer(PERFORMANCE_LIMITS.longTasks),
    stages: Object.fromEntries(PERFORMANCE_STAGES.map(stage => [stage, {
      intervals: buffer(PERFORMANCE_LIMITS.intervals), windows: 0
    }]))
  }]));
  let enabled = false, raf = null, previous = null, stage = null, lastTime = null, session = null;
  const longTasksSupported = Boolean(LongTaskObserver?.supportedEntryTypes?.includes('longtask'));
  let exhausted = false, observer = null, callbackCount = 0, callbackWorkMs = 0;
  let activeProfile = ORIGINAL_RENDERING_PROFILE, calibrating = false;

  function recordLongTasks(entries) {
    if (!session) return;
    for (const entry of entries) {
      if (entry.startTime >= session.start) {
        profileData[session.profile].longTasks.push({ stage: session.stage, startMs: entry.startTime, durationMs: entry.duration });
      }
    }
  }

  function finish(at) {
    if (!session) return;
    if (observer) {
      recordLongTasks(observer.takeRecords());
      observer.disconnect();
      observer = null;
    }
    const intervals = session.intervals.read();
    if (intervals.length) {
      const { profile, stage, calibration, start } = session;
      const data = profileData[profile];
      if (!calibration) data.stages[stage].windows++;
      data.history.push({ profile, stage, calibration, startMs: start, endMs: at, intervals });
    }
    session = null;
    lastTime = null;
  }

  function wake() {
    if (enabled && !document.hidden && raf === null) raf = clock.request(tick);
  }

  function tick(now) {
    const begun = clock.now();
    raf = null;
    if (!enabled || document.hidden) return;
    const state = readState(now);
    const next = classifyStage(state, previous);
    const profile = state.profile ?? ORIGINAL_RENDERING_PROFILE;
    const calibration = next === 'gallery-idle' && Boolean(state.calibration);
    previous = state;
    if (next !== stage || profile !== activeProfile || calibration !== calibrating) {
      finish(now);
      stage = next;
      activeProfile = profile;
      calibrating = calibration;
      exhausted = false;
    }
    if (next && !exhausted) {
      if (!session) {
        session = { stage: next, profile, calibration, start: now, intervals: buffer(PERFORMANCE_LIMITS.intervals) };
        if (longTasksSupported && !calibration) {
          observer = new LongTaskObserver(list => recordLongTasks(list.getEntries()));
          observer.observe({ type: 'longtask' });
        }
      }
      if (lastTime !== null && now > lastTime) {
        const interval = now - lastTime;
        session.intervals.push(interval);
        const data = profileData[profile];
        (calibration ? data.calibration : data.stages[next].intervals).push(interval);
      }
      lastTime = now;
      const budget = next.endsWith('idle') || next === 'fullscreen' ? IDLE_WINDOW_MS : WINDOW_MS;
      if (now - session.start >= budget) {
        finish(now);
        exhausted = true;
      } else wake();
    }
    callbackCount++;
    callbackWorkMs += clock.now() - begun;
  }

  function stop() {
    if (raf !== null) clock.cancel(raf);
    raf = null;
    finish(clock.now());
    previous = null;
    stage = null;
    calibrating = false;
    exhausted = false;
  }

  function syncVisibility() {
    if (!enabled || document.hidden) { stop(); return; }
    wake();
  }

  document.addEventListener('visibilitychange', syncVisibility);
  return {
    wake,
    changeProfile(profile) {
      // Cut the window at the change itself, including while the monitor is paused.
      stop();
      activeProfile = profile;
      wake();
    },
    pause() { enabled = false; stop(); },
    resume() { enabled = true; syncVisibility(); },
    reset() {
      stop();
      for (const data of Object.values(profileData)) {
        data.calibration.clear(); data.history.clear(); data.longTasks.clear();
        for (const item of Object.values(data.stages)) { item.intervals.clear(); item.windows = 0; }
      }
      callbackCount = 0; callbackWorkMs = 0;
      syncVisibility();
    },
    report({ historyLimit = PERFORMANCE_LIMITS.history } = {}) {
      const profiles = Object.fromEntries(Object.entries(profileData).map(([profile, data]) => {
        const calibration = assessCalibration(data.calibration.read());
        const baseline = calibration.referenceIntervalMs;
        return [profile, {
          calibration,
          summaries: Object.fromEntries(Object.entries(data.stages).map(([name, item]) => [name, {
            windows: item.windows, frames: summarizeFrames(item.intervals.read(), baseline)
          }])),
          history: historyLimit > 0 ? data.history.read().slice(-historyLimit).map(({ intervals, ...item }) => ({
            ...item, frames: summarizeFrames(intervals, item.calibration ? null : baseline)
          })) : [],
          longTasks: data.longTasks.read()
        }];
      }));
      const current = profiles[activeProfile];
      const baseline = current.calibration.referenceIntervalMs;
      return {
        version: 2, enabled, hidden: document.hidden, sampling: session !== null, activeProfile, profiles,
        estimatedFrameIntervalMs: baseline, stage,
        callbackCount, callbackWorkMs,
        live: session ? summarizeFrames(session.intervals.read(), session.calibration ? null : baseline) : null,
        calibration: current.calibration, summaries: current.summaries, history: current.history,
        longTasksSupported, longTasks: current.longTasks
      };
    },
    destroy() {
      enabled = false;
      stop();
      document.removeEventListener('visibilitychange', syncVisibility);
    }
  };
}
