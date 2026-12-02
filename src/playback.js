// Idle autoplay advances the real document scroll. It never intercepts wheel
// or touch input, yields to any interaction, and resumes after an idle pause.
import {
  PLAYBACK_IDLE_RESUME_MS,
  PLAYBACK_INITIAL_DELAY_MS,
  isPlaybackComplete,
  playbackProgress,
  progressFromScroll,
  scrollTopForProgress,
  shouldAutoplay,
} from "./progress.js";

const SCROLL_KEYS = new Set(["ArrowDown", "ArrowUp", "End", "Home", "PageDown", "PageUp", " "]);
const BLOCKING_FOCUS_SELECTOR = "a[href], button, input, select, textarea, summary, [contenteditable='true'], [tabindex]:not([tabindex='-1'])";

export function createPlayback({ journey, stage, motionControl, reducedMotion, requestRender, onMotionStateChange }) {
  const motionControlIcon = motionControl.querySelector("[aria-hidden]");
  const motionControlLabel = motionControl.querySelector(".control-label");
  let journeyMetrics;
  let playbackFrame = 0;
  let playbackResumeTimer = 0;
  let playbackRunning = false;
  let playbackComplete = false;
  let playbackStartedAt = null;
  let playbackStartedFrom = 0;
  let playbackTargetScrollY = 0;
  let pointerActive = false;
  let touching = false;
  let keyboardFocusActive = false;
  let autoplayUserPaused = false;
  let announceManualBeatChanges = false;

  function getJourneyMetrics() {
    if (!journeyMetrics) {
      journeyMetrics = {
        top: journey.offsetTop,
        height: journey.offsetHeight,
        // The sticky stage, not the window: a phone's URL bar resizes the
        // window without moving the story.
        viewportHeight: stage.offsetHeight,
      };
    }
    return journeyMetrics;
  }

  function currentProgress() {
    const metrics = getJourneyMetrics();
    return progressFromScroll(window.scrollY, metrics.top, metrics.height, metrics.viewportHeight);
  }

  function scrollTopFor(progress) {
    const metrics = getJourneyMetrics();
    return scrollTopForProgress(progress, metrics.top, metrics.height, metrics.viewportHeight);
  }

  function clearPlaybackResume() {
    window.clearTimeout(playbackResumeTimer);
    playbackResumeTimer = 0;
  }

  function cancelPlaybackFrame() {
    window.cancelAnimationFrame(playbackFrame);
    playbackFrame = 0;
    playbackRunning = false;
    playbackStartedAt = null;
  }

  function hasBlockingInteraction() {
    const active = document.activeElement;
    const keyboardFocus = keyboardFocusActive
      && active instanceof Element
      && active !== motionControl
      && active.matches(BLOCKING_FOCUS_SELECTOR);
    return keyboardFocus || Boolean(document.querySelector("details[open]"));
  }

  function autoplayContext(progress = currentProgress()) {
    return {
      progress,
      reducedMotion: reducedMotion.matches,
      hash: window.location.hash,
      visibilityState: document.visibilityState,
      pointerActive,
      blockingInteraction: hasBlockingInteraction(),
      userPaused: autoplayUserPaused,
    };
  }

  function canAutoplay(progress = currentProgress()) {
    return shouldAutoplay(autoplayContext(progress));
  }

  // Floating notes share Pause, reduced motion, visibility and blocking focus.
  function allowsAmbientMotion() {
    return !reducedMotion.matches
      && !autoplayUserPaused
      && document.visibilityState === "visible"
      && !hasBlockingInteraction();
  }

  function syncMotionControl() {
    if (reducedMotion.matches) {
      motionControl.disabled = true;
      motionControl.dataset.paused = "false";
      motionControl.setAttribute("aria-pressed", "false");
      motionControl.setAttribute("aria-label", "Automatic scrolling / 자동 스크롤 (모션 축소 설정으로 자동 스크롤 꺼짐)");
      motionControlIcon.dataset.icon = "off";
      motionControlLabel.textContent = "Motion off";
      return;
    }

    motionControl.disabled = false;
    motionControl.dataset.paused = String(autoplayUserPaused);
    // Pressed means automatic scrolling is on.
    motionControl.setAttribute("aria-pressed", String(!autoplayUserPaused));
    motionControl.setAttribute("aria-label", "Automatic scrolling / 자동 스크롤");
    motionControlIcon.dataset.icon = autoplayUserPaused ? "play" : "pause";
    motionControlLabel.textContent = autoplayUserPaused ? "Resume" : "Pause";
  }

  function syncPlaybackState() {
    const state = reducedMotion.matches
      ? "reduced"
      : window.location.hash
        ? "anchored"
        : autoplayUserPaused
          ? "paused"
          : playbackComplete
            ? "complete"
            : playbackRunning
              ? "playing"
              : "waiting";
    document.body.dataset.playback = state;
    syncMotionControl();
    onMotionStateChange();
  }

  // A link such as the skip link leaves a hash that holds the page still; the
  // reader's next move inside the journey releases it.
  function clearAnchor() {
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }

  function setUserPaused(paused) {
    autoplayUserPaused = paused;
    if (!paused) clearAnchor();
    syncMotionControl();
    if (paused) suspendPlayback();
    else schedulePlaybackResume();
  }

  function playbackStep(timestamp) {
    if (!playbackRunning) return;
    const progressAtFrame = currentProgress();
    if (!canAutoplay(progressAtFrame)) {
      playbackComplete = isPlaybackComplete(progressAtFrame);
      cancelPlaybackFrame();
      syncPlaybackState();
      return;
    }
    if (playbackStartedAt === null) playbackStartedAt = timestamp;
    const progress = playbackProgress(playbackStartedFrom, timestamp - playbackStartedAt);
    playbackTargetScrollY = scrollTopFor(progress);
    window.scrollTo({
      top: playbackTargetScrollY,
      behavior: "auto",
    });
    if (progress >= 1) {
      cancelPlaybackFrame();
      playbackComplete = true;
      syncPlaybackState();
      return;
    }
    playbackFrame = window.requestAnimationFrame(playbackStep);
  }

  function beginPlayback() {
    clearPlaybackResume();
    cancelPlaybackFrame();
    announceManualBeatChanges = false;
    const progress = currentProgress();
    playbackComplete = isPlaybackComplete(progress);
    if (!canAutoplay(progress)) {
      syncPlaybackState();
      return;
    }
    playbackComplete = false;
    playbackStartedFrom = progress;
    playbackRunning = true;
    syncPlaybackState();
    playbackFrame = window.requestAnimationFrame(playbackStep);
  }

  function schedulePlaybackResume(delayMs = PLAYBACK_IDLE_RESUME_MS) {
    clearPlaybackResume();
    const progress = currentProgress();
    playbackComplete = isPlaybackComplete(progress);
    syncPlaybackState();
    if (!canAutoplay(progress)) return;
    playbackResumeTimer = window.setTimeout(beginPlayback, delayMs);
  }

  function suspendPlayback({ resume = false } = {}) {
    clearPlaybackResume();
    cancelPlaybackFrame();
    syncPlaybackState();
    if (resume) schedulePlaybackResume();
  }

  function pauseForDiscreteInput() {
    announceManualBeatChanges = true;
    suspendPlayback({ resume: true });
  }

  function beginPointerInteraction() {
    pointerActive = true;
    keyboardFocusActive = false;
    announceManualBeatChanges = true;
    suspendPlayback();
  }

  function endPointerInteraction() {
    pointerActive = false;
    schedulePlaybackResume();
  }

  function suspendForViewLifecycle() {
    pointerActive = false;
    touching = false;
    suspendPlayback();
  }

  function resumeFromViewLifecycle() {
    pointerActive = false;
    requestRender();
    schedulePlaybackResume();
  }

  // Autoplay's own scroll lands on its target; any other scroll is the reader's.
  function handleScroll() {
    if (playbackRunning && Math.abs(window.scrollY - playbackTargetScrollY) > 2) pauseForDiscreteInput();
    else if (!playbackRunning) schedulePlaybackResume();
    requestRender();
  }

  function attach() {
    motionControl.addEventListener("click", () => {
      setUserPaused(!autoplayUserPaused);
    });
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("wheel", pauseForDiscreteInput, { passive: true });
    window.addEventListener("pointerdown", beginPointerInteraction, { passive: true });
    window.addEventListener("pointerup", endPointerInteraction, { passive: true });
    // Native touch scrolling cancels the pointer while the finger is still
    // down; the touch itself ends the interaction.
    window.addEventListener("pointercancel", () => { if (!touching) endPointerInteraction(); }, { passive: true });
    window.addEventListener("touchstart", () => { touching = true; }, { passive: true });
    const endTouch = (event) => {
      if (event.touches.length) return;
      touching = false;
      endPointerInteraction();
    };
    window.addEventListener("touchend", endTouch, { passive: true });
    window.addEventListener("touchcancel", endTouch, { passive: true });
    window.addEventListener("blur", suspendForViewLifecycle);
    window.addEventListener("focus", resumeFromViewLifecycle);
    window.addEventListener("pagehide", suspendForViewLifecycle);
    window.addEventListener("pageshow", resumeFromViewLifecycle);
    window.addEventListener("keydown", (event) => {
      if (event.key === "Tab") keyboardFocusActive = true;
      if (SCROLL_KEYS.has(event.key)) pauseForDiscreteInput();
    });
    document.addEventListener("focusin", (event) => {
      if (keyboardFocusActive
        && event.target instanceof Element
        && event.target !== motionControl
        && event.target.matches(BLOCKING_FOCUS_SELECTOR)) suspendPlayback();
    });
    document.addEventListener("focusout", () => {
      window.requestAnimationFrame(() => schedulePlaybackResume());
    });
    document.querySelectorAll("details").forEach((details) => {
      details.addEventListener("toggle", () => {
        if (details.open) suspendPlayback();
        else schedulePlaybackResume();
      });
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") suspendForViewLifecycle();
      else resumeFromViewLifecycle();
    });
    window.addEventListener("hashchange", () => {
      // The title links to the top of the journey; that does not hold the page.
      if (window.location.hash === "#top") clearAnchor();
      if (window.location.hash) suspendPlayback();
      else schedulePlaybackResume();
    });
  }

  return {
    attach,
    currentProgress,
    scrollTopFor,
    allowsAmbientMotion,
    announcesChanges: () => announceManualBeatChanges,
    suspend: () => suspendPlayback(),
    scheduleResume: () => schedulePlaybackResume(),

    invalidateMetrics() {
      journeyMetrics = undefined;
    },

    // Chapter navigation is a direct, announced jump on the same native scroll.
    navigateTo(progress) {
      announceManualBeatChanges = true;
      clearAnchor();
      window.scrollTo({ top: scrollTopFor(progress), behavior: "auto" });
      schedulePlaybackResume();
    },

    isUserPaused: () => autoplayUserPaused,

    start(progress) {
      syncPlaybackState();
      if (canAutoplay(progress)) schedulePlaybackResume(PLAYBACK_INITIAL_DELAY_MS);
    },
  };
}
