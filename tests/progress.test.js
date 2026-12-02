import test from "node:test";
import assert from "node:assert/strict";
import {
  BEAT_DURATIONS_MS,
  BEAT_KEYS,
  CARRIER_HANDOFF_STARTS,
  MACHINE_CUTS,
  PLAYBACK_DURATION_MS,
  PLAYBACK_IDLE_RESUME_MS,
  PLAYBACK_INITIAL_DELAY_MS,
  SCENE_FADE_WINDOWS,
  SCENE_TRANSITION_MS,
  SCROLL_PHYSICAL_KNOTS,
  SCROLL_TIMELINE_KNOTS,
  STOPS,
  beatLocal,
  beatState,
  CARRIER_ARRIVALS,
  CARRIER_TRAVEL_STARTS,
  directNavigationProgress,
  isPlaybackComplete,
  machineProgress,
  physicalProgressFromTimelineProgress,
  playbackProgress,
  progressFromScroll,
  sceneAlpha,
  sceneDrift,
  scrollTopForProgress,
  shouldAutoplay,
  timelineProgressFromPhysicalProgress,
} from "../src/progress.js";

test("progress partition follows the comprehension-weighted seven-beat timing", () => {
  assert.deepEqual(BEAT_DURATIONS_MS, [3_800, 5_200, 18_000, 4_400, 4_800, 4_000, 1_800]);
  assert.deepEqual(STOPS.map((value) => Math.round(value * 1e10) / 1e10), [0, 0.0904761905, 0.2142857143, 0.6428571429, 0.7476190476, 0.8619047619, 0.9571428571, 1]);
  assert.equal(beatState(0).index, 0);
  assert.equal(beatState(STOPS[1] - 1e-6).index, 0);
  assert.equal(beatState(STOPS[1]).index, 1);
  assert.equal(beatState(STOPS[3]).index, 3);
  assert.equal(beatState(1).index, 6);
});

test("local beat progress is normalized and clamped", () => {
  assert.equal(beatState(-2).progress, 0);
  assert.equal(beatState(2).progress, 1);
  assert.ok(Math.abs(beatState(STOPS[1] / 2).local - 0.5) < 1e-9);
});

test("scroll mapping and inverse mapping round-trip through calibrated physical pacing", () => {
  const top = 120;
  const height = 8600;
  const viewport = 900;
  assert.deepEqual(
    SCROLL_TIMELINE_KNOTS.map((value) => Math.round(value * 1e6) / 1e6),
    [0, 0.090476, 0.214286, 0.291429, 0.385714, 0.462857, 0.548571, 0.642857, 0.747619, 0.861905, 0.957143, 1],
  );
  assert.deepEqual(
    SCROLL_PHYSICAL_KNOTS,
    [0, 0.07, 0.18, 0.27, 0.37, 0.45, 0.55, 0.64, 0.74, 0.86, 0.94, 1],
  );
  SCROLL_TIMELINE_KNOTS.forEach((timeline, index) => {
    const physical = SCROLL_PHYSICAL_KNOTS[index];
    assert.ok(Math.abs(physicalProgressFromTimelineProgress(timeline) - physical) < 1e-12);
    assert.ok(Math.abs(timelineProgressFromPhysicalProgress(physical) - timeline) < 1e-12);
  });
  let previous = -1;
  for (let index = 0; index <= 1000; index += 1) {
    const value = index / 1000;
    const y = scrollTopForProgress(value, top, height, viewport);
    const roundTrip = progressFromScroll(y, top, height, viewport);
    assert.ok(Math.abs(roundTrip - value) < 1e-12);
    assert.ok(y >= previous);
    previous = y;
  }
});

test("idle autoplay uses the 42-second comprehension-weighted reference", () => {
  assert.equal(PLAYBACK_DURATION_MS, 42_000);
  assert.equal(PLAYBACK_INITIAL_DELAY_MS, 1_100);
  assert.equal(PLAYBACK_IDLE_RESUME_MS, 2_000);
  assert.deepEqual(BEAT_DURATIONS_MS.map((duration) => duration / 1000), [3.8, 5.2, 18, 4.4, 4.8, 4, 1.8]);
  assert.equal(playbackProgress(0, 21_000), 0.5);
  assert.equal(playbackProgress(0.25, 10_500), 0.5);
  assert.equal(playbackProgress(0.9, 4_200), 1);
});

test("idle autoplay is available at any unanchored in-journey position", () => {
  const base = { progress: 0.2, reducedMotion: false, hash: "", visibilityState: "visible", pointerActive: false, blockingInteraction: false, userPaused: false };
  assert.equal(shouldAutoplay(base), true);
  assert.equal(shouldAutoplay({ ...base, progress: 0 }), true);
  assert.equal(shouldAutoplay({ ...base, progress: 0.999 }), true);
  assert.equal(isPlaybackComplete(0.999), false);
  assert.equal(isPlaybackComplete(0.999_999), true);
  assert.equal(shouldAutoplay({ ...base, progress: 0.999_999 }), false);
  assert.equal(shouldAutoplay({ ...base, progress: 1 }), false);
  assert.equal(shouldAutoplay({ ...base, reducedMotion: true }), false);
  assert.equal(shouldAutoplay({ ...base, hash: "#transcript" }), false);
  assert.equal(shouldAutoplay({ ...base, visibilityState: "hidden" }), false);
  assert.equal(shouldAutoplay({ ...base, pointerActive: true }), false);
  assert.equal(shouldAutoplay({ ...base, blockingInteraction: true }), false);
  assert.equal(shouldAutoplay({ ...base, userPaused: true }), false);
});

test("scene alpha is bounded and each beat is visible at midpoint", () => {
  for (let index = 0; index < 7; index += 1) {
    const midpoint = (STOPS[index] + STOPS[index + 1]) / 2;
    assert.equal(sceneAlpha(midpoint, index), 1);
    assert.ok(sceneAlpha(midpoint, index) >= 0 && sceneAlpha(midpoint, index) <= 1);
  }
});

test("scene handoffs use boundary-specific fade-through-paper timing", () => {
  assert.deepEqual(SCENE_TRANSITION_MS, [700, 650, 900, 800, 800, 950]);
  assert.deepEqual(
    SCENE_FADE_WINDOWS.map((value) => Math.round(value * 1e10) / 1e10),
    [0.0083333333, 0.0077380952, 0.0107142857, 0.0095238095, 0.0095238095, 0.0113095238],
  );
  assert.deepEqual(
    CARRIER_HANDOFF_STARTS.map((value) => Math.round(value * 1e10) / 1e10),
    [0.8157894737, 0.875, 0.95, 0.8181818182, 0.8333333333, 0.7625, 1],
  );
  for (let boundary = 1; boundary < STOPS.length - 1; boundary += 1) {
    const fade = SCENE_FADE_WINDOWS[boundary - 1];
    assert.equal(sceneAlpha(STOPS[boundary], boundary - 1), 0);
    assert.equal(sceneAlpha(STOPS[boundary], boundary), 0);
    assert.ok(Math.abs(sceneAlpha(STOPS[boundary] - fade / 2, boundary - 1) - 0.5) < 1e-9);
    assert.equal(sceneAlpha(STOPS[boundary] - fade / 2, boundary), 0);
    assert.equal(sceneAlpha(STOPS[boundary] + fade / 2, boundary - 1), 0);
    assert.ok(Math.abs(sceneAlpha(STOPS[boundary] + fade / 2, boundary) - 0.5) < 1e-9);
  }
  CARRIER_HANDOFF_STARTS.slice(0, -1).forEach((start, index) => {
    const beatDurationMs = (STOPS[index + 1] - STOPS[index]) * PLAYBACK_DURATION_MS;
    assert.ok(Math.abs((1 - start) * beatDurationMs - SCENE_TRANSITION_MS[index]) < 1e-9);
  });
});

test("direct navigation lands on the first readable scene hold", () => {
  const targets = STOPS.slice(0, -1).map((start, index) => directNavigationProgress(start, index));
  assert.deepEqual(targets.map((value) => Math.round(value * 1e10) / 1e10), [0, 0.0988095238, 0.2220238095, 0.6535714286, 0.7571428571, 0.8714285714, 0.968452381]);
  // Every chapter lands on its own scene at full opacity, with the one before it gone.
  targets.forEach((target, index) => {
    assert.equal(sceneAlpha(target, index), 1);
    if (index > 0) assert.equal(sceneAlpha(target, index - 1), 0);
  });
});

test("every scene reads its own clamped local progress from the one scroll clock", () => {
  assert.deepEqual(BEAT_KEYS, ["intent", "transport", "machine", "representation", "attention", "action", "collective"]);
  for (let index = 0; index < 7; index += 1) {
    assert.equal(beatLocal(STOPS[index], index), 0);
    assert.equal(beatLocal(STOPS[index + 1], index), 1);
    assert.equal(beatLocal(0, index), 0);
    assert.equal(beatLocal(1, index), 1);
  }
  const probe = (STOPS[4] + STOPS[5]) / 2;
  assert.ok(Math.abs(beatLocal(probe, 4) - beatState(probe).local) < 1e-12);
});

test("Machine cuts partition its 18 s and anchor the physical scroll map", () => {
  assert.deepEqual(MACHINE_CUTS, [0.18, 0.4, 0.58, 0.78]);
  assert.equal(machineProgress(0), STOPS[2]);
  assert.equal(machineProgress(1), STOPS[3]);
  assert.deepEqual(SCROLL_TIMELINE_KNOTS.slice(3, 7), MACHINE_CUTS.map(machineProgress));
});

test("scenes drift up as they leave and rise into place as they arrive, only while fading", () => {
  for (let boundary = 1; boundary < STOPS.length - 1; boundary += 1) {
    const cut = STOPS[boundary];
    const fade = SCENE_FADE_WINDOWS[boundary - 1];
    assert.equal(sceneDrift(cut - fade - 1e-6, boundary - 1), 0);
    assert.equal(sceneDrift(cut, boundary - 1), -1);
    assert.equal(sceneDrift(cut, boundary), 1);
    assert.equal(sceneDrift(cut + fade, boundary), 0);
    const middle = (STOPS[boundary] + STOPS[boundary + 1]) / 2;
    assert.equal(sceneDrift(middle, boundary), 0);
  }
  assert.equal(sceneDrift(0, 0), 0, "the first scene is already in place");
});

test("the carrier travels across both fades of a boundary, then extends as long again", () => {
  assert.deepEqual(CARRIER_ARRIVALS[0], { travelled: 0, arrived: 0 });
  assert.equal(CARRIER_TRAVEL_STARTS.at(-1), 1);
  for (let index = 1; index < STOPS.length - 1; index += 1) {
    const fade = SCENE_FADE_WINDOWS[index - 1];
    const span = STOPS[index + 1] - STOPS[index];
    const previousSpan = STOPS[index] - STOPS[index - 1];
    // The head leaves as the old scene starts fading and arrives as the new one has faded in.
    assert.ok(Math.abs(STOPS[index - 1] + CARRIER_TRAVEL_STARTS[index - 1] * previousSpan - (STOPS[index] - fade)) < 1e-12);
    assert.ok(Math.abs(STOPS[index] + CARRIER_ARRIVALS[index].travelled * span - (STOPS[index] + fade)) < 1e-12);
    assert.ok(Math.abs(STOPS[index] + CARRIER_ARRIVALS[index].arrived * span - (STOPS[index] + 2 * fade)) < 1e-12);
    // Before that, the line draws into its head while the old scene is fully visible.
    assert.equal(sceneAlpha(STOPS[index - 1] + CARRIER_HANDOFF_STARTS[index - 1] * previousSpan, index - 1), 1);
  }
});
