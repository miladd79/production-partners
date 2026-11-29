import { ORIGINAL_RENDERING_PROFILE, RENDERING_PROFILES } from './performance-config.js';

export const PROFILE_QUIET_MS = 160;

export function profileSafety(state) {
  if (state.hidden) return 'tab-hidden';
  if (state.modal) return 'modal';
  if (state.target != null || state.queued != null) return 'stage-transition';
  if (state.liveCanvas) return 'visible-live-canvas';
  if (state.moving) return 'scroll-or-resize';
  if (state.layered || (state.motion && state.progress > 0 && state.progress < .999)) return 'unsettled-stage';
  if (state.animating) return 'active-animation';
  return 'safe';
}

export function hasFiniteAnimation(document) {
  return (document.getAnimations?.() ?? []).some(animation =>
    (animation.pending || animation.playState === 'running') &&
    Number.isFinite(animation.effect?.getComputedTiming().endTime));
}

export function createProfileController({ readSafety, apply, now }) {
  let requested = ORIGINAL_RENDERING_PROFILE;
  let active = requested;
  let pending = null;
  const history = [];
  function record(event, reason) {
    if (history.length === 30) history.shift();
    history.push({ event, atMs: now(), requested, active, pending, reason });
  }
  function check() {
    if (!pending) return;
    const reason = readSafety();
    if (reason !== 'safe') return reason;
    if (!apply(RENDERING_PROFILES[pending])) return 'visible-live-canvas';
    active = pending;
    pending = null;
    record('applied', reason);
  }
  return {
    get active() { return active; },
    request(profile) {
      if (!Object.hasOwn(RENDERING_PROFILES, profile) || profile === requested) return;
      requested = profile;
      pending = profile === active ? null : profile;
      record(pending ? 'requested' : 'cancelled', pending ? readSafety() : null);
      return check();
    },
    check,
    snapshot() {
      return { active, requested, pending, safePoint: readSafety(), history: [...history] };
    }
  };
}
