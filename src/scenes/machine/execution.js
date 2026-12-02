import { clamp, phase, smoothstep } from "../../math.js";
import { frameFromPixels } from "../../frames.js";
import { setLine, svg } from "../../dom.js";

// Tiles per dimension in the drawing, and the output tile this block computes.
const TILES = 4;
const OUTPUT_TILE = Object.freeze({ row: 1, col: 2 });

export function executionViewportOffset(lineTop, lineHeight, viewportHeight, contentHeight) {
  const viewport = Math.max(0, viewportHeight);
  const maximum = Math.max(0, contentHeight - viewport);
  const centered = lineTop + lineHeight / 2 - viewport / 2;
  return Math.min(maximum, Math.max(0, centered));
}

// Source lines advance in order, weighted by emphasis; each phase completes
// after its last line during a short hold (one per phase, or one for all).
export function executionLineState(progress, phaseLineCounts = [7, 8, 6, 3, 8], completionHold = 2, discrete = false, lineWeights = []) {
  const counts = phaseLineCounts.map((count) => Math.max(1, Math.floor(count)));
  const holdFor = (phase) => Math.max(1, Math.floor(Array.isArray(completionHold) ? completionHold[phase] ?? 1 : completionHold));
  const timeline = [];
  let lineIndex = 0;
  counts.forEach((count, phase) => {
    for (let offset = 0; offset < count; offset += 1) {
      const weight = Math.max(1, Math.floor(lineWeights[lineIndex] || 1));
      for (let tick = 0; tick < weight; tick += 1) timeline.push({ type: "line", line: lineIndex, phase });
      lineIndex += 1;
    }
    for (let offset = 0; offset < holdFor(phase); offset += 1) timeline.push({ type: "complete", phase });
  });
  const step = discrete ? timeline.length - 1 : Math.min(timeline.length - 1, Math.floor(clamp(progress) * timeline.length));
  const entry = timeline[step];
  const phaseEndLine = counts.slice(0, entry.phase + 1).reduce((sum, count) => sum + count, 0) - 1;
  const currentLine = entry.type === "line" ? entry.line : -1;
  const completedLine = entry.type === "line" ? entry.line - 1 : phaseEndLine;
  const activatedPhase = entry.type === "complete" ? entry.phase : -1;
  const completedPhase = entry.phase - (entry.type === "complete" ? 0 : 1);
  const phaseStartStep = timeline.findIndex(item => item.phase === entry.phase);
  const nextPhaseStep = timeline.findIndex(item => item.phase > entry.phase);
  const phaseEndStep = nextPhaseStep < 0 ? timeline.length : nextPhaseStep;
  const phaseProgress = discrete ? 1 : clamp((clamp(progress) * timeline.length - phaseStartStep) / (phaseEndStep - phaseStartStep));
  return { step, totalSteps: timeline.length, currentLine, completedLine, currentPhase: entry.phase, activatedPhase, completedPhase, phaseProgress };
}

// Where the kernel is in the drawing, phase by phase: the block maps onto C,
// one tile of A and B loads, the threads sync, the multiply-add moves the
// tiles along K while C accumulates, then C is stored inside the bounds.
export function tilingState(state, discrete = false) {
  if (discrete) return { mapped: true, map: 1, load: 1, sync: 1, along: TILES - 1, k: -1, accumulated: 1, store: 1, stored: true };
  const phase = state.currentPhase;
  const within = (index) => (phase < index ? 0 : phase === index ? state.phaseProgress : 1);
  // The multiply-add glides both tiles along K while C accumulates.
  const compute = within(3);
  const along = (TILES - 1) * smoothstep(compute);
  return {
    mapped: phase >= 0,
    map: within(0),
    load: within(1),
    sync: within(2),
    along,
    k: phase >= 1 && phase <= 3 ? Math.round(along) : -1,
    accumulated: compute,
    store: within(4),
    stored: phase === 4 && state.activatedPhase === 4,
  };
}

// A (M × K) on the left, B (K × N) on top, C (M × N) where they meet. Each
// tile shows its 4 × 4 elements; the output tile shows its threads.
function buildTiling(diagram) {
  const size = 40, gap = 20, left = 24, top = 24, cell = size - 3;
  const cx = left + TILES * size + gap, cy = top + TILES * size + gap;
  const { row, col } = OUTPUT_TILE;
  const target = { x: cx + col * size, y: cy + row * size };
  diagram.setAttribute("viewBox", `0 0 ${cx + TILES * size + 24} ${cy + TILES * size + 44}`);
  const add = (parent, tag, attributes) => parent.appendChild(svg(tag, attributes));
  const bounds = add(diagram, "rect", { class: "bounds", x: cx - 6, y: cy - 6, width: TILES * size + 9, height: TILES * size + 9 });
  const elements = (x0, y0) => Array.from({ length: 3 }, (_, i) => {
    const d = (i + 1) * cell / 4;
    return `M${x0 + d} ${y0}v${cell}M${x0} ${y0 + d}h${cell}`;
  }).join("");
  const matrix = (x0, y0, name) => {
    const group = add(diagram, "g", { class: `matrix matrix-${name}` });
    const tiles = Array.from({ length: TILES }, (_, r) => Array.from({ length: TILES }, (_, c) =>
      add(group, "rect", { x: x0 + c * size, y: y0 + r * size, width: cell, height: cell })));
    let d = "";
    for (let r = 0; r < TILES; r += 1) for (let c = 0; c < TILES; c += 1) d += elements(x0 + c * size, y0 + r * size);
    add(group, "path", { class: "elements", d });
    return tiles;
  };
  const a = matrix(left, cy, "a");
  const b = matrix(cx, top, "b");
  const c = matrix(cx, cy, "c");
  const label = (x, y, text, anchor = "middle") => diagram.appendChild(svg("text", { class: "matrix-label", x, y, "text-anchor": anchor, "font-size": 15 }, text));
  label(left + TILES * size / 2, cy + TILES * size + 30, "A");
  label(cx + TILES * size + 10, top + TILES * size / 2, "B", "start");
  label(cx + TILES * size / 2, cy + TILES * size + 30, "C = A × B");

  const quad = (parent, cls) => Array.from({ length: 16 }, (_, i) => add(parent, "rect", {
    class: cls, x: (i % 4) * cell / 4 + 1, y: Math.floor(i / 4) * cell / 4 + 1, width: cell / 4 - 2, height: cell / 4 - 2,
  }));
  const threadsGroup = add(diagram, "g", { class: "threads", transform: `translate(${target.x} ${target.y})` });
  const threads = quad(threadsGroup, "thread");
  const outline = add(diagram, "rect", { class: "target-outline", x: target.x, y: target.y, width: cell, height: cell, pathLength: 1 });
  const streams = [add(diagram, "line", { class: "stream" }), add(diagram, "line", { class: "stream" })];
  const tileWindow = () => {
    const group = add(diagram, "g", { class: "tile-window" });
    const cells = quad(group, "element");
    const frame = add(group, "rect", { class: "frame", width: cell, height: cell });
    return { group, cells, frame };
  };
  return { a, b, c, bounds, threads, outline, streams, windows: [tileWindow(), tileWindow()], size, cell, left, top, target };
}

// The kernel runs from as the view settles until the line leaves for Encoding;
// the loop's closing line holds longest while the loop repeats along K.
export const RUN = Object.freeze([0.79, 0.95]);
export const COMPLETION_HOLDS = Object.freeze([2, 2, 2, 8, 2]);

function runProgress(local, discrete = false) {
  return discrete ? 1 : clamp((local - RUN[0]) / (RUN[1] - RUN[0]));
}

export function createExecution(section) {
  const code = section.querySelector(".execution-code");
  const lines = [...code.querySelectorAll("span")];
  const weights = lines.map(line => Number(line.dataset.durationWeight) || 1);
  // Each line's leading spaces, so a wrapped statement hangs under its indent.
  lines.forEach((line) => line.style.setProperty("--indent", String(line.textContent.length - line.textContent.trimStart().length)));
  const flow = section.querySelector(".execution-flow");
  const stages = [...flow.querySelectorAll("li")];
  const phaseLineCounts = stages.map((_, stageIndex) => lines.filter((line) => Number(line.dataset.stages) === stageIndex).length);
  const tiling = buildTiling(section.querySelector(".tiling"));
  const listing = code.firstElementChild;
  const cursor = listing.insertBefore(document.createElement("i"), lines[0]);
  cursor.className = "execution-cursor";
  const lineState = (progress, discrete = false) => executionLineState(progress, phaseLineCounts, COMPLETION_HOLDS, discrete, weights);
  const focusLine = (state) => lines[state.currentLine >= 0 ? state.currentLine : Math.max(0, state.completedLine)];

  // A highlight glides from each statement to the next, and the listing
  // scrolls with it, so the fast pass reads as one steady sweep.
  // Reduced motion leaves the source pane available for manual reading.
  function followActiveLine(progress, state, discrete, started) {
    cursor.hidden = discrete || !started;
    if (discrete) return;
    const step = clamp(progress * state.totalSteps - .5, 0, state.totalSteps - 1);
    const from = focusLine(lineState((Math.floor(step) + .5) / state.totalSteps));
    const to = focusLine(lineState((Math.min(state.totalSteps - 1, Math.floor(step) + 1) + .5) / state.totalSteps));
    const t = step - Math.floor(step);
    const top = from.offsetTop + (to.offsetTop - from.offsetTop) * t;
    const height = from.offsetHeight + (to.offsetHeight - from.offsetHeight) * t;
    const emphasis = Number(from.hasAttribute("data-emphasis")) * (1 - t) + Number(to.hasAttribute("data-emphasis")) * t;
    cursor.style.transform = `translateY(${top.toFixed(2)}px)`;
    cursor.style.height = `${height.toFixed(2)}px`;
    cursor.style.setProperty("--emphasis", emphasis.toFixed(3));
    code.scrollTop = executionViewportOffset(top + listing.offsetTop - code.offsetTop, height, code.clientHeight, code.scrollHeight);
  }

  function drawTiling(state, discrete) {
    const pose = tilingState(state, discrete);
    const { row, col } = OUTPUT_TILE;
    const { size, cell, left, top, target } = tiling;
    const used = (index) => index < Math.floor(pose.along + 1e-9) || pose.store > 0;
    // The row of A and column of B this block needs light up from C outward.
    const band = (distance) => pose.map > .25 + distance * .15;
    const mark = (tiles, pick) => tiles.forEach((cells, r) => cells.forEach((node, c) => node.setAttribute("class", pick(r, c) || "")));
    mark(tiling.a, (r, c) => (r !== row ? "" : used(c) ? "is-used" : band(TILES - 1 - c) ? "is-band" : ""));
    mark(tiling.b, (r, c) => (c !== col ? "" : used(r) ? "is-used" : band(TILES - 1 - r) ? "is-band" : ""));
    mark(tiling.c, (r, c) => (r === row && c === col && pose.stored ? "is-stored" : ""));
    tiling.bounds.classList.toggle("is-checking", pose.store > 0 && !discrete);
    tiling.bounds.style.opacity = String(discrete ? .6 : pose.map * .6 + Math.sin(Math.PI * pose.store) * .4);
    tiling.outline.style.strokeDashoffset = String(1 - phase(pose.map, 0, .5));

    // One tile of A and one of B: loaded element by element, then synced.
    const loaded = discrete ? 1 : pose.load;
    const settled = pose.sync >= 1;
    const visible = discrete ? 0 : Math.min(1, pose.load * 4) * (1 - pose.store);
    const pulse = Math.sin(Math.PI * pose.sync);
    const positions = [[left + pose.along * size, target.y], [target.x, top + pose.along * size]];
    tiling.windows.forEach(({ group, cells, frame }, index) => {
      const [x, y] = positions[index];
      group.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
      group.style.opacity = String(visible);
      group.classList.toggle("is-settled", settled);
      frame.style.strokeWidth = String(1.5 + pulse * 1.5);
      cells.forEach((node, i) => { node.style.opacity = String(clamp(loaded * 16 - i)); });
    });

    // Multiply-add: both tiles stream into C and every thread accumulates.
    const flow = !discrete && state.currentPhase === 3 ? 1 : 0;
    const [ax, ay] = positions[0];
    const [bx, by] = positions[1];
    setLine(tiling.streams[0], ax + cell, ay + cell / 2, target.x, target.y + cell / 2);
    setLine(tiling.streams[1], bx + cell / 2, by + cell, target.x + cell / 2, target.y);
    tiling.streams.forEach((stream) => {
      stream.style.opacity = String(flow);
      stream.style.strokeDashoffset = String(-pose.accumulated * 64);
    });
    tiling.threads.forEach((node, i) => {
      const [r, c] = [Math.floor(i / 4), i % 4];
      const shown = discrete ? 1 : clamp(pose.map * 3 - 1.2 - i * .05);
      const sum = pose.stored ? 1 : clamp(pose.accumulated * 1.25 - (r + c) * .04);
      node.style.opacity = String(shown * (.14 + sum * .76));
    });
  }

  return {
    render(local, discrete, alpha) {
      const progress = runProgress(local, discrete);
      const state = lineState(progress, discrete);
      const started = discrete || local >= RUN[0];
      section.style.opacity = String(alpha);
      // A short rise on entry; the listing then holds still while it runs.
      section.style.transform = `translateY(${(1 - (discrete ? 1 : phase(local, 0.78, 0.81))) * 16}px)`;
      lines.forEach((line, index) => {
        const isActive = started && index === state.currentLine;
        line.classList.toggle("is-active", isActive);
        line.classList.toggle("is-complete", started && !isActive && index <= state.completedLine);
      });
      code.dataset.phase = started && !discrete ? String(state.currentPhase) : "";
      stages.forEach((stage, index) => {
        const isActive = started && index === state.activatedPhase;
        const done = index < state.currentPhase ? 1 : index === state.currentPhase ? state.phaseProgress : 0;
        stage.style.setProperty("--step", String(started && !discrete ? done : 0));
        stage.classList.toggle("is-active", isActive);
        stage.classList.toggle("is-running", started && !isActive && index === state.currentPhase);
        stage.classList.toggle("is-complete", started && !isActive && index <= state.completedPhase);
      });
      drawTiling(started ? state : { currentPhase: -1, phaseProgress: 0, activatedPhase: -1 }, discrete);
      followActiveLine(progress, state, discrete, started);
    },

    // Down the step list, one step per phase.
    carrierPath(stageRect) {
      const boxes = stages.map(node => node.getBoundingClientRect());
      const horizontal = Math.abs(boxes.at(-1).left - boxes[0].left) > Math.abs(boxes.at(-1).top - boxes[0].top);
      if (horizontal) {
        const y = boxes[0].bottom + 4;
        return [frameFromPixels(boxes[0].left, y, boxes[0].left, y, stageRect), ...boxes.map(box => frameFromPixels(boxes[0].left, y, box.right, y, stageRect))];
      }
      const x = boxes[0].left - 10;
      const y = boxes[0].top;
      return [frameFromPixels(x, y, x, y, stageRect), ...boxes.map(box => frameFromPixels(x, y, x, box.bottom, stageRect))];
    },

    // Completed phases, as a fraction of the carrier path.
    carrierProgress(local) {
      const state = lineState(runProgress(local));
      return (state.currentPhase + state.phaseProgress) / stages.length;
    },
  };
}
