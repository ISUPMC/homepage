// Floating source notes and each scene's research-area label. Notes have their
// own non-narrative clock: they circulate shuffled subsets and can never
// advance the journey.
import { clamp, smoothstep } from "./math.js";
import { appendListItems, appendText, svg } from "./dom.js";
import { SCENE_AREAS } from "./research-areas.js";
import {
  CARD_CYCLE_MS,
  floatingCardCapacity,
  floatingCardPage,
  shuffledCardOrder,
  spotlightCardState,
  stableCardUnit,
} from "./card-cycle.js";

// The front of a paperclip gripping the slip's top edge: its bend shows above
// the paper, one loop runs down the face and the other is behind the slip.
const CLIP_PATH = "M8.5 8V5a3.5 3.5 0 0 0-7 0v18.5a4.5 4.5 0 0 0 9 0V10";

// A note names one source of the scene: publisher, title and cited sections.
function createNote(scene, card) {
  const article = document.createElement("article");
  article.className = "spotlight-card";
  article.dataset.scene = scene.scene;
  article.dataset.cardId = card.id;
  article.setAttribute("aria-hidden", "true");
  article.lang = "en";
  const clip = svg("svg", { class: "spotlight-clip", viewBox: "0 0 12 30", "aria-hidden": "true" });
  clip.append(svg("path", { d: CLIP_PATH }));
  article.append(clip);
  appendText(article, "p", "spotlight-meta", card.publisher);
  appendText(article, "h2", "", card.title);
  if (card.locator) appendText(article, "p", "spotlight-status", card.locator);
  return article;
}

function sceneAreaAt(scene, local) {
  return scene.timeline.findLast(([start]) => local >= start)?.[1] ?? scene.timeline[0][1];
}

function entriesAt(scene, local, discrete) {
  return scene.cards.map((card) => ({
    card,
    state: spotlightCardState(local, discrete, card),
  }));
}

const eligibleAt = (scene, local, discrete) => entriesAt(scene, local, discrete).filter(({ state }) => state.opacity > 0.01);

export function createNotes({ reducedMotion, canCycle, pools }) {
  const scenes = pools.map((pool) => ({ ...pool, ...SCENE_AREAS[pool.scene] }));
  const sessionSeed = String(Math.random());
  const hosts = new Map();
  let timer = 0;
  let step = 0;
  let signature = "";
  let activeSceneIndex = 0;
  let activeLocal = 0;

  scenes.forEach((scene) => {
    const host = document.querySelector(`[data-scene="${scene.scene}"]`);
    if (!host) return;
    if (scene.anchor !== "existing") {
      const panel = document.createElement("div");
      panel.className = `scene-areas is-${scene.anchor}`;
      panel.dataset.sceneAreas = scene.scene;
      panel.lang = "en";
      const label = document.createElement("p");
      label.textContent = "Research areas";
      panel.append(label, appendListItems(document.createElement("ul"), [scene.timeline[0][1]]));
      host.append(panel);
    }
    scene.cards.forEach((card) => host.append(createNote(scene, card)));
    const areas = host.querySelector("[data-scene-areas]");
    hosts.set(scene.scene, {
      host,
      areas,
      slots: new Map(),
      order: [],
      orderKey: "",
      appearances: 0,
      areaItem: areas?.querySelector("li") ?? null,
      cards: new Map(scene.cards.map((card) => [card.id, host.querySelector(`[data-card-id="${card.id}"]`)])),
    });
  });

  // Each visit gets a seeded lane, tilt and drift within the note strip.
  function position(element, layoutIndex, visibleCount, sceneName) {
    const viewportWidth = window.innerWidth;
    const height = window.innerHeight;
    const discrete = reducedMotion.matches;
    const layoutKey = [sceneName, layoutIndex, visibleCount, viewportWidth, height, element.dataset.floatVisit, discrete].join(":");
    if (element.dataset.floatLayout === layoutKey) return;
    const width = document.documentElement.clientWidth || viewportWidth;
    const headerHeight = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 68;
    const seed = `${sessionSeed}:${element.dataset.cardId}:${element.dataset.floatVisit}`;
    const xUnit = stableCardUnit(seed, 1);
    const yUnit = stableCardUnit(seed, 17);
    const durationUnit = stableCardUnit(seed, 31);
    const direction = stableCardUnit(seed, 53) < 0.5 ? -1 : 1;
    const tiltDirection = stableCardUnit(seed, 79) < 0.5 ? -1 : 1;
    let cardWidth, left, top, driftX, driftY, angle, roll;

    if (viewportWidth <= 620) {
      const gap = 14;
      cardWidth = Math.min(168, Math.max(148, viewportWidth * 0.42), (width - 24 - gap * (visibleCount - 1)) / visibleCount);
      const totalWidth = visibleCount * cardWidth + (visibleCount - 1) * gap;
      left = width - totalWidth - 12 + layoutIndex * (cardWidth + gap);
      top = headerHeight + 31 + yUnit * 2;
      driftX = 1.75;
      driftY = 2;
      angle = tiltDirection * (1.3 + yUnit * 1.2);
      roll = 0.7;
    } else if (height <= 600) {
      cardWidth = 172;
      const gap = 22;
      const totalWidth = visibleCount * cardWidth + (visibleCount - 1) * gap;
      left = width - 20 - totalWidth + layoutIndex * (cardWidth + gap);
      top = headerHeight + 14;
      driftX = 6;
      driftY = 1.5;
      angle = tiltDirection * (1.5 + yUnit);
      roll = 0.7;
    } else {
      const regionLeft = width * 0.46;
      const laneCount = floatingCardCapacity(viewportWidth, height);
      const cellWidth = (width - regionLeft - 22) / laneCount;
      cardWidth = Math.min(viewportWidth < 1180 ? 184 : Math.max(196, Math.min(236, viewportWidth * 0.15)), cellWidth - 18);
      const room = Math.max(0, cellWidth - cardWidth - 12);
      left = regionLeft + layoutIndex * cellWidth + (cellWidth - cardWidth) / 2 + (xUnit - 0.5) * room * 0.2;
      top = headerHeight + height * 0.035 + 2 + yUnit;
      driftX = Math.min(28, room * 0.3);
      driftY = 2;
      angle = tiltDirection * (1.8 + yUnit * 1.6);
      roll = 0.8;
    }

    element.style.setProperty("--float-left", `${left.toFixed(2)}px`);
    element.style.setProperty("--float-top", `${top.toFixed(2)}px`);
    element.style.setProperty("--float-width", `${cardWidth.toFixed(2)}px`);
    element.style.setProperty("--float-drift-x", `${driftX.toFixed(2)}px`);
    element.style.setProperty("--float-drift-y", `${driftY.toFixed(2)}px`);
    element.style.setProperty("--float-angle", `${discrete ? 0 : angle.toFixed(2)}deg`);
    element.style.setProperty("--float-roll", `${roll}deg`);
    element.style.setProperty("--float-direction", String(direction));
    element.style.setProperty("--float-y-direction", String(yUnit < 0.5 ? -1 : 1));
    element.style.setProperty("--float-duration", `${(10 + durationUnit * 8).toFixed(2)}s`);
    element.style.setProperty("--float-delay", `${(-durationUnit * 8).toFixed(2)}s`);
    element.dataset.floatSlot = String(layoutIndex);
    element.dataset.floatLayout = layoutKey;
  }

  function apply(sceneIndex, local, discrete) {
    const scene = scenes[sceneIndex];
    if (!scene) return;
    const hostState = hosts.get(scene.scene);
    if (!hostState) return;
    if (hostState.areas) {
      const t = discrete ? 1 : smoothstep(clamp((local - 0.08) / 0.22));
      const area = sceneAreaAt(scene, local);
      if (hostState.areaItem && hostState.areaItem.textContent !== area) hostState.areaItem.textContent = area;
      hostState.areas.style.opacity = String(0.72 + t * 0.28);
      hostState.areas.style.transform = `translateY(${(1 - t) * 10}px)`;
    }

    const entries = entriesAt(scene, local, discrete);
    const eligible = entries.filter(({ state }) => state.opacity > 0.01);
    const capacity = floatingCardCapacity(window.innerWidth, window.innerHeight);
    const cycleStep = sceneIndex === activeSceneIndex && !discrete ? step : 0;
    const round = eligible.length ? Math.floor(cycleStep / eligible.length) : 0;
    const poolKey = `${discrete}:${round}:${eligible.map(({ card }) => card.id).join("|")}`;
    if (hostState.orderKey !== poolKey) {
      const ids = eligible.map(({ card }) => card.id);
      // Keep notes already on screen at the front when eligibility changes.
      // The remaining pool is shuffled without replacement, including 20+ notes.
      const carried = discrete ? [] : [...hostState.slots.keys()].filter((id) => ids.includes(id)).slice(0, capacity);
      const remaining = ids.filter((id) => !carried.includes(id));
      const order = discrete ? remaining.map((_, index) => index) : shuffledCardOrder(remaining.length, `${sessionSeed}:${scene.scene}:${poolKey}`);
      hostState.order = [...carried, ...order.map((index) => remaining[index])];
      hostState.orderKey = poolKey;
    }
    const page = floatingCardPage(eligible.length, capacity, cycleStep);
    const visibleIds = new Set(page.map((index) => hostState.order[index]));
    const visibleEntries = page.map((index) => eligible.find(({ card }) => card.id === hostState.order[index]));
    for (const [id, slot] of hostState.slots) {
      if (!visibleIds.has(id) || slot >= capacity) hostState.slots.delete(id);
    }
    const freeSlots = shuffledCardOrder(capacity, `${sessionSeed}:${scene.scene}:slot:${cycleStep}`)
      .filter((slot) => ![...hostState.slots.values()].includes(slot));
    visibleEntries.forEach(({ card }) => {
      const element = hostState.cards.get(card.id);
      if (!element) return;
      if (!hostState.slots.has(card.id)) {
        hostState.slots.set(card.id, freeSlots.shift());
        element.dataset.floatVisit = String(++hostState.appearances);
      }
      position(element, hostState.slots.get(card.id), capacity, scene.scene);
    });

    hostState.host.dataset.cardPage = String(eligible.length ? ((cycleStep % eligible.length) + eligible.length) % eligible.length + 1 : 0);
    hostState.host.dataset.cardPages = String(eligible.length);
    hostState.host.dataset.visibleCards = String(visibleEntries.length);

    entries.forEach(({ card, state: cardState }) => {
      const element = hostState.cards.get(card.id);
      if (!element) return;
      const eligibleNow = cardState.opacity > 0.01;
      const shownOnPage = eligibleNow && visibleIds.has(card.id);
      const opacity = shownOnPage ? cardState.opacity : 0;
      element.style.opacity = String(opacity);
      element.style.clipPath = "none";
      element.style.visibility = eligibleNow ? "visible" : "hidden";
      element.dataset.active = shownOnPage ? "true" : "false";
      element.setAttribute("aria-hidden", String(!shownOnPage));
    });
  }

  function stop() {
    window.clearTimeout(timer);
    timer = 0;
  }

  function schedule(delayMs = CARD_CYCLE_MS) {
    stop();
    if (reducedMotion.matches) return;
    timer = window.setTimeout(tick, delayMs);
  }

  function syncMotionState() {
    document.body.dataset.cardMotion = canCycle() ? "running" : "paused";
  }

  function tick() {
    timer = 0;
    if (canCycle()) {
      const scene = scenes[activeSceneIndex];
      const eligible = scene ? eligibleAt(scene, activeLocal, false) : [];
      if (eligible.length > floatingCardCapacity(window.innerWidth, window.innerHeight)) {
        step += 1;
        apply(activeSceneIndex, activeLocal, false);
      }
    }
    syncMotionState();
    schedule();
  }

  return {
    apply,
    schedule,
    stop,
    syncMotionState,

    // Restart the circulation whenever the active scene's eligible pool changes.
    track(sceneIndex, local, discrete) {
      const scene = scenes[sceneIndex];
      if (!scene) return;
      activeSceneIndex = sceneIndex;
      activeLocal = local;
      const eligible = eligibleAt(scene, local, discrete);
      const capacity = floatingCardCapacity(window.innerWidth, window.innerHeight);
      const next = `${scene.scene}:${capacity}:${eligible.map(({ card }) => card.id).join(",")}`;
      if (next === signature) return;
      signature = next;
      step = 0;
      schedule();
    },
  };
}
