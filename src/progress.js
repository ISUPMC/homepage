// Semantic timing and the invertible physical-scroll map. Native scroll is the
// only narrative clock; every scene state below is derived from it.
import { clamp, smoothstep } from "./math.js";

export const BEAT_KEYS = Object.freeze(["intent", "transport", "machine", "representation", "attention", "action", "collective"]);
export const PLAYBACK_DURATION_MS = 42_000;
export const BEAT_DURATIONS_MS = Object.freeze([3_800, 5_200, 18_000, 4_400, 4_800, 4_000, 1_800]);
const beatStops = [0];
let elapsedBeatMs = 0;
BEAT_DURATIONS_MS.forEach((duration) => {
  elapsedBeatMs += duration;
  beatStops.push(elapsedBeatMs / PLAYBACK_DURATION_MS);
});
export const STOPS = Object.freeze(beatStops);

// Machine's single 18 s animation is cut into five sections at these locals:
// facility | fabric | package | datapath | execution.
export const MACHINE_CUTS = Object.freeze([0.18, 0.4, 0.58, 0.78]);

export function machineProgress(local) {
  return STOPS[2] + (STOPS[3] - STOPS[2]) * local;
}

export const SCROLL_TIMELINE_KNOTS = Object.freeze([
  0,
  STOPS[1],
  STOPS[2],
  ...MACHINE_CUTS.map(machineProgress),
  STOPS[3],
  STOPS[4],
  STOPS[5],
  STOPS[6],
  1,
]);
export const SCROLL_PHYSICAL_KNOTS = Object.freeze([
  0,
  0.07,
  0.18,
  0.27,
  0.37,
  0.45,
  0.55,
  0.64,
  0.74,
  0.86,
  0.94,
  1,
]);

export const PLAYBACK_INITIAL_DELAY_MS = 1_100;
export const PLAYBACK_IDLE_RESUME_MS = 2_000;
export const PLAYBACK_COMPLETE_PROGRESS = 0.999_999;
export const SCENE_TRANSITION_MS = Object.freeze([700, 650, 900, 800, 800, 950]);
export const SCENE_FADE_WINDOWS = Object.freeze(
  SCENE_TRANSITION_MS.map((duration) => (duration / 2) / PLAYBACK_DURATION_MS),
);

// Beat-local carrier handoff windows. Leaving a scene the line draws into its
// head from its handoff start until the scene begins to fade; the head then
// travels across both fades. Entering the next scene it arrives as that scene
// finishes fading in, then extends for as long again.
export const CARRIER_HANDOFF_STARTS = Object.freeze(
  STOPS.slice(0, -1).map((start, index) => {
    if (index === STOPS.length - 2) return 1;
    const beatDurationMs = (STOPS[index + 1] - start) * PLAYBACK_DURATION_MS;
    return Math.max(0, 1 - SCENE_TRANSITION_MS[index] / beatDurationMs);
  }),
);

export const CARRIER_TRAVEL_STARTS = Object.freeze(
  STOPS.slice(0, -1).map((start, index) => index === STOPS.length - 2 ? 1 : 1 - SCENE_FADE_WINDOWS[index] / (STOPS[index + 1] - start)),
);

export const CARRIER_ARRIVALS = Object.freeze(
  STOPS.slice(0, -1).map((start, index) => {
    const fade = index === 0 ? 0 : SCENE_FADE_WINDOWS[index - 1] / (STOPS[index + 1] - start);
    return Object.freeze({ travelled: fade, arrived: 2 * fade });
  }),
);

export function playbackProgress(startProgress, elapsedMs, durationMs = PLAYBACK_DURATION_MS) {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 1;
  return clamp(startProgress + Math.max(0, elapsedMs) / durationMs);
}

export function isPlaybackComplete(progress) {
  return clamp(progress) >= PLAYBACK_COMPLETE_PROGRESS;
}

export function shouldAutoplay({ progress, reducedMotion, hash, visibilityState, pointerActive = false, blockingInteraction = false, userPaused = false }) {
  return !reducedMotion
    && !hash
    && visibilityState === "visible"
    && !pointerActive
    && !blockingInteraction
    && !userPaused
    && !isPlaybackComplete(progress);
}

export function beatState(progress, stops = STOPS) {
  const u = clamp(progress);
  let index = stops.length - 2;
  for (let i = 0; i < stops.length - 1; i += 1) {
    if (u < stops[i + 1] || (u === 1 && i === stops.length - 2)) {
      index = i;
      break;
    }
  }
  const span = stops[index + 1] - stops[index];
  return {
    progress: u,
    index,
    local: span === 0 ? 0 : clamp((u - stops[index]) / span),
    start: stops[index],
    end: stops[index + 1],
  };
}

// Every scene renders from its own clamped local progress, active or not.
export function beatLocal(progress, index) {
  return clamp((progress - STOPS[index]) / (STOPS[index + 1] - STOPS[index]));
}

export function sceneAlpha(progress, index, stops = STOPS, fadeWindows = SCENE_FADE_WINDOWS) {
  const u = clamp(progress);
  const start = stops[index];
  const end = stops[index + 1];
  const incomingFade = index === 0 ? 0 : fadeWindows[index - 1];
  const outgoingFade = index === stops.length - 2 ? 0 : fadeWindows[index];
  const fadeIn = index === 0 || incomingFade <= 0 ? 1 : smoothstep((u - start) / incomingFade);
  const fadeOut = index === stops.length - 2 || outgoingFade <= 0 ? 1 : 1 - smoothstep((u - (end - outgoingFade)) / outgoingFade);
  return clamp(Math.min(fadeIn, fadeOut));
}

// A leaving scene drifts up as it fades and an arriving one rises into place:
// -1 fully up and gone, 0 at rest, 1 fully below and not yet in.
export function sceneDrift(progress, index, stops = STOPS, fadeWindows = SCENE_FADE_WINDOWS) {
  const u = clamp(progress);
  const start = stops[index];
  const end = stops[index + 1];
  const incomingFade = index === 0 ? 0 : fadeWindows[index - 1];
  const outgoingFade = index === stops.length - 2 ? 0 : fadeWindows[index];
  if (incomingFade > 0 && u < start + incomingFade) return 1 - smoothstep((u - start) / incomingFade);
  if (outgoingFade > 0 && u > end - outgoingFade) return -smoothstep((u - (end - outgoingFade)) / outgoingFade);
  return 0;
}

// Direct navigation lands just after the chapter's scene has faded in.
export function directNavigationProgress(start, index, fadeWindows = SCENE_FADE_WINDOWS) {
  if (index === 0) return 0;
  return clamp(start + (fadeWindows[index - 1] ?? 0));
}

export function timelineProgressFromPhysicalProgress(progress, timelineKnots = SCROLL_TIMELINE_KNOTS, physicalKnots = SCROLL_PHYSICAL_KNOTS) {
  return mapProgressBetweenKnots(progress, physicalKnots, timelineKnots);
}

export function physicalProgressFromTimelineProgress(progress, timelineKnots = SCROLL_TIMELINE_KNOTS, physicalKnots = SCROLL_PHYSICAL_KNOTS) {
  return mapProgressBetweenKnots(progress, timelineKnots, physicalKnots);
}

function mapProgressBetweenKnots(progress, sourceKnots, targetKnots) {
  const value = clamp(progress);
  if (sourceKnots.length !== targetKnots.length || sourceKnots.length < 2) return value;
  let index = sourceKnots.length - 2;
  for (let candidate = 0; candidate < sourceKnots.length - 1; candidate += 1) {
    if (value <= sourceKnots[candidate + 1]) {
      index = candidate;
      break;
    }
  }
  const sourceStart = sourceKnots[index];
  const sourceSpan = sourceKnots[index + 1] - sourceStart;
  if (sourceSpan <= 0) return clamp(targetKnots[index]);
  const local = clamp((value - sourceStart) / sourceSpan);
  return clamp(targetKnots[index] + (targetKnots[index + 1] - targetKnots[index]) * local);
}

export function progressFromScroll(scrollY, journeyTop, journeyHeight, viewportHeight) {
  const travel = Math.max(1, journeyHeight - viewportHeight);
  const physicalProgress = clamp((scrollY - journeyTop) / travel);
  return timelineProgressFromPhysicalProgress(physicalProgress);
}

export function scrollTopForProgress(progress, journeyTop, journeyHeight, viewportHeight) {
  const travel = Math.max(1, journeyHeight - viewportHeight);
  const physicalProgress = physicalProgressFromTimelineProgress(progress);
  return journeyTop + physicalProgress * travel;
}
