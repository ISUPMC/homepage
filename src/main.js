// Boot and the render loop. Native scroll owns narrative state: every frame is
// derived from the current scroll position, forward or reverse.
import { BEAT_KEYS, beatLocal, beatState, sceneAlpha, sceneDrift } from "./progress.js";
import { CHAPTERS, chapterAt } from "./chapters.js";
import { createCarrier } from "./carrier.js";
import { createSceneHandoffs } from "./scene-handoffs.js";
import { createNotes } from "./notes.js";
import { createPlayback } from "./playback.js";
import { setupThemeToggle } from "./theme-toggle.js";
import { RESEARCH_AREAS } from "./research-areas.js";
import { sourceCards } from "./sources.js";
import { loadPrototypeContent, renderResearchAreas, renderSources, renderTranscript } from "./transcript.js";
import { createIntentScene } from "./scenes/intent.js";
import { createTransportScene } from "./scenes/transport.js";
import { createMachineScene } from "./scenes/machine/index.js";
import { createEncodingScene } from "./scenes/encoding.js";
import { createAttentionScene } from "./scenes/attention.js";
import { createActionScene } from "./scenes/action.js";
import { createCollectiveScene } from "./scenes/collective.js";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const journey = document.querySelector("#journey");
const stage = document.querySelector("#stage");
const beatNav = document.querySelector(".beat-nav");
const navButtons = [...document.querySelectorAll("[data-progress]")];
const progressElement = document.querySelector("#journey-progress");
const beatCounter = document.querySelector("#beat-counter");
const beatLive = document.querySelector("#beat-live");
const sceneRoot = (key) => stage.querySelector(`[data-scene="${key}"]`);

async function boot() {
  setupThemeToggle();
  const handoffs = createSceneHandoffs(stage);
  const scenes = [
    createIntentScene(sceneRoot("intent")),
    createTransportScene(sceneRoot("transport")),
    createMachineScene(sceneRoot("machine"), stage),
    createEncodingScene(sceneRoot("representation")),
    createAttentionScene(sceneRoot("attention")),
    createActionScene(sceneRoot("action")),
    createCollectiveScene(sceneRoot("collective"), RESEARCH_AREAS),
  ];
  const carrier = createCarrier(document.querySelector("#carrier"), stage, scenes);
  renderResearchAreas(RESEARCH_AREAS);

  const data = await loadPrototypeContent();
  renderTranscript(data, CHAPTERS);
  renderSources(data);
  let playback;
  const notes = createNotes({ reducedMotion, canCycle: () => playback.allowsAmbientMotion(), pools: sourceCards(data) });

  const lastRenderedLocals = Array(scenes.length).fill(Number.NaN);
  let lastRenderDiscrete;
  let lastBeat = -1;
  let lastChapter = -1;
  let lastProgress = 0;
  let lastJourneyHeight = journey.offsetHeight;
  let scheduled = false;

  // Scenes re-render only when their own local progress or the motion mode changes.
  function renderScenes(progress, discrete) {
    const modeChanged = discrete !== lastRenderDiscrete;
    scenes.forEach((scene, index) => {
      const local = beatLocal(progress, index);
      if (modeChanged || !Number.isFinite(lastRenderedLocals[index]) || Math.abs(local - lastRenderedLocals[index]) > 0.000_01) {
        scene.render(local, discrete);
        notes.apply(index, local, discrete);
        lastRenderedLocals[index] = local;
      }
    });
    lastRenderDiscrete = discrete;
  }

  // Each boundary fades out through paper before the next scene fades in; the
  // leaving scene drifts up and the arriving one rises into place.
  function applySceneAlphas(progress, state, discrete) {
    scenes.forEach((scene, index) => {
      const alpha = discrete ? (index === state.index ? 1 : 0) : sceneAlpha(progress, index);
      const drift = discrete ? 0 : sceneDrift(progress, index) * 12;
      scene.layers.forEach((layer) => {
        layer.style.opacity = String(alpha);
        layer.style.translate = drift ? `0 ${drift.toFixed(2)}px` : "";
        layer.dataset.active = alpha > 0.015 ? "true" : "false";
      });
    });
  }

  // Past the journey's end, the header switches from chapter progress to reading.
  function syncJourneyNavigation(chapterIndex) {
    const shouldHide = window.scrollY > playback.scrollTopFor(1) + 1;
    if (beatNav.hidden !== shouldHide) beatNav.hidden = shouldHide;
    const statusText = shouldHide ? "읽기 / READ" : `${String(chapterIndex + 1).padStart(2, "0")} / ${String(CHAPTERS.length).padStart(2, "0")}`;
    const statusLabel = shouldHide ? "Transcript reading / 기술 여정 읽기" : "Journey progress / 기술 여정 진행률";
    if (beatCounter.textContent !== statusText) beatCounter.textContent = statusText;
    if (progressElement.getAttribute("aria-label") !== statusLabel) progressElement.setAttribute("aria-label", statusLabel);
    if (shouldHide && document.body.dataset.reading !== "true") document.body.dataset.reading = "true";
    if (!shouldHide && document.body.dataset.reading) delete document.body.dataset.reading;
  }

  function render(progress) {
    lastProgress = progress;
    handoffs.reset();
    const state = beatState(progress);
    const discrete = reducedMotion.matches;
    notes.track(state.index, beatLocal(progress, state.index), discrete);
    applySceneAlphas(progress, state, discrete);
    renderScenes(progress, discrete);
    carrier.render(state, discrete);
    handoffs.render(progress, discrete);
    progressElement.value = progress;

    if (state.index !== lastBeat) {
      document.body.dataset.currentBeat = BEAT_KEYS[state.index];
      lastBeat = state.index;
    }
    const currentChapter = chapterAt(progress);
    if (currentChapter !== lastChapter) {
      document.body.dataset.currentChapter = CHAPTERS[currentChapter].id;
      navButtons.forEach((button, index) => {
        if (index === currentChapter) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
        button.parentElement.toggleAttribute("data-current", index === currentChapter);
      });
      if (playback.announcesChanges()) beatLive.textContent = CHAPTERS[currentChapter].label;
      lastChapter = currentChapter;
    }
    syncJourneyNavigation(currentChapter);
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      render(playback.currentProgress());
    });
  }

  playback = createPlayback({
    journey,
    stage,
    motionControl: document.querySelector("#motion-control"),
    reducedMotion,
    requestRender: schedule,
    onMotionStateChange: notes.syncMotionState,
  });
  playback.attach();

  navButtons.forEach((button, index) => {
    const chapter = CHAPTERS[index];
    button.dataset.chapter = chapter.id;
    button.dataset.progress = String(chapter.start);
    button.setAttribute("aria-label", `${String(index + 1).padStart(2, "0")} ${chapter.label}`);
    button.title = chapter.label;
    button.addEventListener("click", () => playback.navigateTo(playback.isUserPaused() ? chapter.still ?? chapter.entry : chapter.entry));
  });
  // A resize or rotation that changes the journey's length keeps the reader's
  // place in the story rather than their pixel offset.
  function relayout() {
    const keep = lastProgress;
    const inJourney = window.scrollY <= playback.scrollTopFor(1) + 1;
    playback.invalidateMetrics();
    if (journey.offsetHeight !== lastJourneyHeight) {
      lastJourneyHeight = journey.offsetHeight;
      if (inJourney) window.scrollTo({ top: playback.scrollTopFor(keep), behavior: "auto" });
    }
    lastRenderedLocals.fill(Number.NaN);
    schedule();
  }
  window.addEventListener("resize", relayout);
  // Text is measured for the caret and the line; measure again once the fonts are in.
  document.fonts?.ready.then(relayout);
  reducedMotion.addEventListener("change", () => {
    schedule();
    if (reducedMotion.matches) {
      notes.stop();
      playback.suspend();
    } else {
      notes.schedule();
      playback.scheduleResume();
    }
  });

  const progress = playback.currentProgress();
  render(progress);
  playback.start(progress);
}

boot().catch((error) => {
  console.error(error);
  beatLive.textContent = "내용을 불러오지 못했습니다 / Content failed to load";
  document.body.dataset.loadError = "true";
  const loadError = document.querySelector("#load-error");
  const reloadControl = document.querySelector("#reload-control");
  if (loadError) loadError.hidden = false;
  reloadControl?.addEventListener("click", () => window.location.reload());
});
