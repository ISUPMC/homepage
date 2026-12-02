// A simplified tiled-GEMM datapath for explanation, not a vendor design or cycle model.
import { clamp, phase, smoothstep } from "../../math.js";
import { frameFromPixels, lerpFrame } from "../../frames.js";
import { svg } from "../../dom.js";

const STAGE_ORDER = Object.freeze(["index", "load", "barrier", "compute", "store"]);

// The stages run at an even pace from when the compute surface has opened onto
// the datapath until the line leaves for the kernel listing.
export function logicZoomState(local, discrete = false) {
  const progress = discrete ? 1 : clamp((clamp(local) - 0.605) / 0.125);
  const core = discrete ? 1 : smoothstep(clamp((progress - 0.38) / 0.28));
  const step = Math.min(STAGE_ORDER.length - 1, Math.floor(progress * STAGE_ORDER.length));
  return { progress, core, currentStage: STAGE_ORDER[step] };
}

// The bounds-check wire is drawn before the store.
export function datapathStaging(local, progress, reduced = false) {
  return { gate: reduced ? 1 : phase(progress, .4, .58) };
}

// The carrier walks the blocks in the order a tile moves through them, in step
// with the highlighted stage: index, load, sync, compute, store.
export const CARRIER_ROUTE = Object.freeze(["address", "global", "shared", "barrier", "mac", "acc", "bounds", "output"]);
// Each stage's blocks, as positions on the route.
const STAGE_STOPS = Object.freeze([[0], [1, 2], [3], [4, 5], [6, 7]]);

// Where the carrier is on the route: when a stage lights up it moves to that
// stage's first block, then on to its second, and holds until the next stage.
export function carrierRoutePosition(progress) {
  const scaled = clamp(progress) * STAGE_ORDER.length;
  const stage = Math.min(STAGE_ORDER.length - 1, Math.floor(scaled));
  const within = scaled - stage;
  const stops = STAGE_STOPS[stage];
  const previous = stage === 0 ? 0 : STAGE_STOPS[stage - 1].at(-1);
  const arrive = smoothstep(clamp(within / 0.45));
  if (stops.length === 1) return previous + (stops[0] - previous) * arrive;
  const onward = smoothstep(clamp((within - 0.5) / 0.45));
  return within < 0.5 ? previous + (stops[0] - previous) * arrive : stops[0] + (stops[1] - stops[0]) * onward;
}

// [key, title, detail lines, stage, extra class]
const BLOCKS = Object.freeze([
  ["address", "Address", ["tile index, k0"], "index", ""],
  ["global", "Global memory", ["A", "B"], "load", "logic-bank"],
  ["shared", "Shared memory", ["Tile of A", "Tile of B"], "load", ""],
  ["barrier", "Sync", [], "barrier", ""],
  ["mac", "Multiply-add", [], "compute", ""],
  ["acc", "Accumulators", ["one per thread"], "compute", ""],
  ["bounds", "Bounds check", ["row < M, col < N"], "store", ""],
  ["output", "Global memory", ["C"], "store", "logic-bank-output"],
]);

function layout(tall) {
  return tall
    ? {
        box: [600, 900], size: 20,
        blocks: { address: [40, 30, 240, 90], global: [310, 30, 250, 150], shared: [310, 230, 250, 200], barrier: [310, 456, 250, 40], mac: [310, 520, 250, 260], acc: [40, 560, 230, 110], bounds: [40, 700, 230, 90], output: [40, 816, 230, 64] },
        wires: { index: ["M280 75H310"], load: ["M435 180V230"], barrier: ["M435 430V456", "M435 496V520"], compute: ["M310 615H270"], store: ["M155 670V700"], decision: "M155 790V816" },
      }
    : {
        box: [1000, 620], size: 18,
        blocks: { address: [40, 36, 200, 80], global: [40, 160, 200, 190], shared: [300, 140, 220, 230], barrier: [560, 140, 48, 230], mac: [650, 100, 310, 310], acc: [700, 460, 260, 110], bounds: [380, 460, 260, 110], output: [40, 460, 280, 110] },
        wires: { index: ["M140 116V160"], load: ["M240 225H300", "M240 295H300"], barrier: ["M520 255H560", "M608 255H650"], compute: ["M830 410V460"], store: ["M700 515H640"], decision: "M380 515H320" },
      };
}

export function createTiledDatapath(root) {
  root.replaceChildren();
  root.classList.add('tiled-datapath');
  const nets = svg('g', { class: 'rtl-routes' });
  const memory = svg('g', { class: 'logic-memory' });
  const core = svg('g', { class: 'logic-core' });
  root.append(nets, memory, core);
  const blocks = Object.fromEntries(BLOCKS.map(([key, title, lines, stage, cls]) => {
    const g = svg('g', { class: `logic-symbol rtl-block ${cls}`.trim(), 'data-logic-stage': stage, 'data-rtl-block': key });
    (key === 'global' || key === 'output' ? memory : core).append(g);
    return [key, { g, title, lines }];
  }));
  const routes = Object.fromEntries(STAGE_ORDER.map((stage) => {
    const g = svg('g', { class: `logic-nets${stage === 'barrier' || stage === 'index' ? ' logic-control-net' : ''}`, 'data-logic-stage': stage });
    nets.append(g);
    return [stage, g];
  }));
  // Stable hook: the bounds-check wire is animated before writeback.
  const ready = svg('path', { class: 'logic-decision-wire', pathLength: 1 });
  let mode;
  let cells = [];

  let slots = [];

  const grid = (parent, x, y, size, count, cls) => {
    for (let row = 0; row < count; row += 1) for (let col = 0; col < count; col += 1) {
      slots.push(parent.appendChild(svg('rect', { class: cls, x: x + col * size, y: y + row * size, width: size - 3, height: size - 3 })));
    }
  };

  function build(compact) {
    if (mode === compact) return;
    mode = compact;
    const plan = layout(compact);
    root.setAttribute('viewBox', `0 0 ${plan.box[0]} ${plan.box[1]}`);
    root.dataset.layout = compact ? 'portrait' : 'landscape';
    cells = [];
    slots = [];
    Object.entries(blocks).forEach(([key, { g, title, lines }]) => {
      const [x, y, w, h] = plan.blocks[key];
      g.replaceChildren();
      g.setAttribute('transform', `translate(${x} ${y})`);
      g.append(svg('rect', { class: 'rtl-shell', width: w, height: h }));
      if (key === 'barrier') {
        const vertical = h > w;
        g.append(svg('text', { class: 'rtl-block-title', x: w / 2, y: h / 2 + 6, 'text-anchor': 'middle', 'font-size': plan.size, transform: vertical ? `rotate(-90 ${w / 2} ${h / 2})` : '' }, title));
        return;
      }
      g.append(svg('text', { class: 'rtl-block-title', x: 16, y: 30, 'font-size': plan.size }, title));
      if (key === 'mac') {
        const pitch = Math.min((w - 40) / 4, (h - 60) / 4);
        for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) {
          const cell = svg('g', { 'data-mac-cell': j * 4 + i, transform: `translate(${20 + i * pitch} ${48 + j * pitch})` });
          cell.append(svg('rect', { class: 'rtl-mac-cell', width: pitch - 8, height: pitch - 8 }));
          cell.append(svg('text', { class: 'rtl-mac-op', x: (pitch - 8) / 2, y: (pitch - 8) / 2 + 6, 'text-anchor': 'middle', 'font-size': plan.size - 2 }, '×+'));
          g.append(cell);
          cells.push(cell);
        }
        return;
      }
      if (key === 'shared') {
        const size = Math.min((w - 48) / 8, (h - 90) / 4);
        lines.forEach((line, index) => {
          const gx = 16 + index * (4 * size + 16);
          g.append(svg('text', { class: 'rtl-detail', x: gx, y: 58, 'font-size': plan.size - 4 }, line));
          grid(g, gx, 70, size, 4, 'rtl-slot');
        });
        return;
      }
      lines.forEach((line, index) => {
        const bank = key === 'global' || key === 'output';
        g.append(svg('text', { class: bank ? 'rtl-bank-label' : 'rtl-detail', x: 16, y: 62 + index * (bank ? 44 : 24), 'font-size': bank ? plan.size + 6 : plan.size - 3 }, line));
      });
    });
    Object.values(routes).forEach(g => g.replaceChildren());
    Object.entries(plan.wires).forEach(([stage, ds]) => {
      if (stage === 'decision') {
        ready.setAttribute('d', ds);
        routes.store.append(ready);
        return;
      }
      ds.forEach((d) => routes[stage].append(svg('path', { class: stage === 'index' || stage === 'barrier' ? '' : 'logic-bus', d })));
    });
  }
  build(window.innerWidth <= 620);
  return {
    layout: build,
    ready,
    render(progress, reduced) {
      // Each thread copies one element of each tile during the load step.
      const loaded = clamp((progress - .2) / .2) * 16;
      slots.forEach((slot, i) => slot.classList.toggle('is-filled', reduced || i % 16 < loaded));
      // A sweep across representative lanes, not a cycle-accurate schedule.
      const wave = Math.max(0, Math.min(1, (progress - .6) / .2)) * 7;
      cells.forEach((cell, i) => cell.classList.toggle('is-fired', reduced || Math.floor(i / 4) + i % 4 <= wave));
    },
  };
}

export function createDatapath(section) {
  const viewport = section.querySelector(".logic-viewport");
  const diagram = section.querySelector("#logic-diagram");
  const rtl = createTiledDatapath(diagram);
  const { ready } = rtl;
  const staged = [...section.querySelectorAll("[data-logic-stage]")];

  return {
    render(local, discrete, alpha, screen) {
      const zoom = logicZoomState(local, discrete);
      const step = STAGE_ORDER.indexOf(zoom.currentStage);
      const pose = datapathStaging(local, zoom.progress, discrete);
      ready.style.strokeDashoffset = String(1 - pose.gate);
      section.style.opacity = String(screen.active ? (screen.rtl > 0 ? 1 : 0) : alpha);
      section.style.clipPath = screen.active ? `inset(0 ${(1 - screen.rtl) * 100}% 0 0)` : "none";
      section.style.transform = `translateY(${(1 - zoom.progress) * 14}px) scale(${0.9 + zoom.progress * 0.1})`;
      const rect = viewport.getBoundingClientRect();
      rtl.layout(rect.height > rect.width * 0.95);
      rtl.render(zoom.progress, discrete);
      staged.forEach((element) => {
        const stage = element.dataset.logicStage;
        const position = STAGE_ORDER.indexOf(stage);
        element.classList.toggle("is-active", stage === zoom.currentStage);
        element.classList.toggle("is-complete", position >= 0 && position < step);
        element.style.opacity = String(discrete ? 1 : position === step ? 1 : position < step ? .78 : .4);
      });
    },

    // A rule under each block on the route, kept inside the viewport.
    carrierPath(stageRect) {
      const view = viewport.getBoundingClientRect();
      const inset = Math.max(4, Math.min(8, view.width * 0.025));
      return CARRIER_ROUTE.map((key) => {
        const box = diagram.querySelector(`[data-rtl-block="${key}"] .rtl-shell`).getBoundingClientRect();
        const y = clamp(box.bottom + 6, view.top + inset, view.bottom - inset);
        const left = clamp(box.left, view.left + inset, view.right - inset);
        const right = clamp(box.right, view.left + inset, view.right - inset);
        return frameFromPixels(left, y, Math.max(left + 1, right), y, stageRect);
      });
    },

    carrierTrace(path, local) {
      const position = carrierRoutePosition(logicZoomState(local).progress);
      const index = Math.min(path.length - 2, Math.floor(position));
      return lerpFrame(path[index], path[index + 1], position - index);
    },
  };
}
