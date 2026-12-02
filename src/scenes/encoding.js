import { clamp, phase, smoothstep } from "../math.js";
import { svgFrame } from "../frames.js";
import { svg } from "../dom.js";

// Two pieces per input, each multiplied by its input's own projection matrix W
// into one column of X; the six columns are the six positions Attention uses.
// Feature shades are authored glyphs, not learned values or tokenizer output.
const FEATURE_PATTERNS = Object.freeze([
  [.82,.34,.61,.45,.94], [.43,.76,.35,.86,.55],
  [.64,.92,.42,.73,.31], [.35,.61,.88,.42,.79],
  [.91,.54,.72,.32,.62], [.56,.33,.83,.65,.92],
]);
const GROUPS = Object.freeze(["TEXT", "IMAGE", "AUDIO"]);
const LANES = 6;
const DIMENSIONS = 5;
const FALLBACK_FRAME = Object.freeze({ x1: 12, y1: 72, x2: 82, y2: 72 });

// Wide screens set the question on two lines per piece; narrow ones one word a
// line, on a taller plate whose lanes and vectors use a phone's height.
function geometry(tall) {
  const g = tall
    ? { box: [600, 900], pitch: 96, first: 60, pieceW: 86, pieceH: 150, wH: 84, cellW: 64, cellH: 76, gap: 58, size: 18, small: 17, weightCols: 8,
      text: [["What", "limits", "how", "fast"], ["a model", "runs on", "one", "GPU?"]] }
    : { box: [1000, 530], pitch: 160, first: 100, pieceW: 128, pieceH: 96, wH: 56, cellW: 52, cellH: 28, gap: 41, size: 13, small: 12, weightCols: 12,
      text: [["What limits", "how fast"], ["a model runs", "on one GPU?"]] };
  g.top = 42;
  g.wTop = g.top + g.pieceH + g.gap + 1;
  g.xTop = g.wTop + g.wH + g.gap - 1;
  g.xBottom = g.xTop + DIMENSIONS * (g.cellH + 4) - 4;
  g.axis = g.xBottom + 28;
  g.xs = Array.from({ length: LANES }, (_, lane) => g.first + lane * g.pitch);
  g.left = g.xs[0] - g.cellW / 2 - 18;
  g.right = g.xs.at(-1) + g.cellW / 2 + 18;
  return g;
}

// Each piece in turn: it lights, its lane carries it through W, and its
// column of X fills from the top.
export function encodingLaneState(local, lane, discrete = false) {
  if (discrete) return { source: 0, travel: 1, pulse: false, fill: 1 };
  const t = clamp((clamp(local) - (.16 + lane * .07)) / .2);
  return {
    source: t > 0 && t < .5 ? Math.sin(Math.PI * t / .5) : 0,
    travel: phase(t, 0, .6),
    pulse: t > 0 && t < .62,
    fill: clamp((t - .55) / .45),
  };
}

export function encodingResolution(local, reduced = false) {
  return reduced ? 1 : phase(local, .70, .80);
}

function imagePixels(patch) {
  return Array.from({ length: 36 }, (_, i) => {
    const x = (i % 6) + patch * 6;
    const row = Math.floor(i / 6);
    return Math.max(0, 1 - Math.hypot((x - 7) / 8, (row - 2) / 5));
  });
}

function audioPath(windowIndex, x0, y0, width, height) {
  return Array.from({ length: 33 }, (_, i) => {
    const t = i * 3 + windowIndex * 96;
    const y = Math.sin(t * .18) * (12 + Math.sin(t * .037) * 15) / 30;
    return `${i ? "L" : "M"}${(x0 + i / 32 * width).toFixed(1)} ${(y0 + y * height / 2).toFixed(1)}`;
  }).join("");
}

export function createEncodingScene(root) {
  const view = root.querySelector(".scene-view");
  const diagram = root.querySelector(".embedding");
  let tall;
  let g;
  let parts;

  function build(isTall) {
    tall = isTall;
    g = geometry(tall);
    diagram.replaceChildren();
    diagram.setAttribute("viewBox", `0 0 ${g.box[0]} ${g.box[1]}`);
    const add = (parent, tag, attributes, text) => parent.appendChild(svg(tag, attributes, text));
    const layer = (cls) => add(diagram, "g", { class: cls });
    const inputs = layer("embedding-inputs");
    const groups = layer("embedding-groups");
    const weights = layer("embedding-weights");
    const lanes = layer("embedding-lanes");
    const matrix = layer("embedding-matrix");
    const pieceLeft = (lane) => g.xs[lane] - g.pieceW / 2;

    GROUPS.forEach((name, group) => {
      const left = pieceLeft(group * 2);
      const right = pieceLeft(group * 2 + 1) + g.pieceW;
      add(groups, "text", { class: "group-name", x: left, y: g.top - 16, "font-size": g.small }, name);
      add(groups, "path", { class: "group-rule", d: `M${left} ${g.top - 6}V${g.top - 10}H${right}V${g.top - 6}` });
      add(weights, "text", { class: "matrix-name", x: left, y: g.wTop - 9, "font-size": g.size }, "W");
      const cellWidth = (right - left) / g.weightCols;
      for (let row = 0; row < 3; row += 1) for (let col = 0; col < g.weightCols; col += 1) {
        add(weights, "rect", { class: "weight", x: left + col * cellWidth + 1, y: g.wTop + row * g.wH / 3 + 1, width: cellWidth - 2, height: g.wH / 3 - 2 });
      }
      add(weights, "rect", { class: "weight-frame", x: left, y: g.wTop, width: right - left, height: g.wH });
    });

    const pieces = g.xs.map((x, lane) => {
      const group = Math.floor(lane / 2);
      const unit = lane % 2;
      const left = pieceLeft(lane);
      const node = add(inputs, "g", { class: "piece" });
      add(node, "rect", { class: "piece-frame", x: left, y: g.top, width: g.pieceW, height: g.pieceH });
      if (group === 0) {
        const lines = g.text[unit];
        lines.forEach((line, index) => add(node, "text", {
          class: "piece-text", x, y: g.top + g.pieceH / 2 + (index - (lines.length - 1) / 2) * g.size * 1.3 + g.size * .35, "text-anchor": "middle", "font-size": g.size,
        }, line));
      } else if (group === 1) {
        const side = Math.min(g.pieceW, g.pieceH) - 16;
        const cell = side / 6;
        imagePixels(unit).forEach((value, i) => {
          const pixel = add(node, "rect", { class: "pixel", x: x - side / 2 + (i % 6) * cell + .5, y: g.top + (g.pieceH - side) / 2 + Math.floor(i / 6) * cell + .5, width: cell - 1, height: cell - 1 });
          pixel.style.opacity = String(.1 + value * .75);
        });
      } else {
        add(node, "path", { class: "wave", d: audioPath(unit, left + 8, g.top + g.pieceH / 2, g.pieceW - 16, g.pieceH - 28) });
      }
      const highlight = add(node, "rect", { class: "piece-highlight", x: left, y: g.top, width: g.pieceW, height: g.pieceH });
      return { node, highlight };
    });

    const wireStart = g.top + g.pieceH;
    const laneParts = g.xs.map((x, lane) => {
      const group = Math.floor(lane / 2);
      const wLeft = pieceLeft(group * 2);
      const cellWidth = (pieceLeft(group * 2 + 1) + g.pieceW - wLeft) / g.weightCols;
      const column = Math.floor((x - wLeft) / cellWidth);
      const glow = add(weights, "rect", { class: "weight-glow", x: wLeft + column * cellWidth, y: g.wTop, width: cellWidth, height: g.wH });
      add(lanes, "line", { class: "lane-base", x1: x, y1: wireStart, x2: x, y2: g.xTop });
      const wire = add(lanes, "line", { class: "lane", x1: x, y1: wireStart, x2: x, y2: wireStart });
      const pulse = add(lanes, "line", { class: "lane-pulse", x1: x, x2: x });
      const cells = FEATURE_PATTERNS[lane].map((value, dimension) => {
        const y = g.xTop + dimension * (g.cellH + 4);
        add(matrix, "rect", { class: "cell-slot", x: x - g.cellW / 2, y, width: g.cellW, height: g.cellH });
        return add(matrix, "rect", { class: "cell", x: x - g.cellW / 2, y, width: g.cellW, height: g.cellH, "fill-opacity": (.1 + value * .62).toFixed(2) });
      });
      return { glow, wire, pulse, cells };
    });

    const bracket = (x, dir) => `M${x + dir * 10} ${g.xTop - 8}H${x}V${g.xBottom + 8}H${x + dir * 10}`;
    const brackets = [add(matrix, "path", { class: "bracket", d: bracket(g.left, 1) }), add(matrix, "path", { class: "bracket", d: bracket(g.right, -1) })];
    if (!tall) add(matrix, "text", { class: "matrix-name", x: g.left - 26, y: (g.xTop + g.xBottom) / 2 + g.size * .35, "font-size": g.size }, "X");
    add(matrix, "line", { class: "position-axis", x1: g.left, y1: g.axis, x2: g.right, y2: g.axis });
    const positions = g.xs.map((x, lane) => {
      add(matrix, "line", { class: "position-tick", x1: x, y1: g.axis - 5, x2: x, y2: g.axis + 5 });
      return add(matrix, "text", { class: "position", x, y: g.axis + 24, "text-anchor": "middle", "font-size": g.small }, String(lane + 1).padStart(2, "0"));
    });
    parts = { pieces, lanes: laneParts, brackets, positions, wireStart };
  }

  function ensureLayout() {
    const rect = view.getBoundingClientRect();
    const isTall = rect.height > rect.width * 0.95;
    if (isTall !== tall) build(isTall);
  }

  // The position axis under X, drawn out as the scene settles.
  function axisFrame(stageRect, drawn = 1) {
    ensureLayout();
    return svgFrame(diagram, g.left, g.axis, g.left + (g.right - g.left) * drawn, g.axis, stageRect, FALLBACK_FRAME);
  }

  build(false);

  return {
    layers: [root],

    render(local, discrete) {
      ensureLayout();
      const entered = discrete ? 1 : smoothstep(clamp((local - .02) / .14));
      const resolution = encodingResolution(local, discrete);
      parts.lanes.forEach((lane, index) => {
        const state = encodingLaneState(local, index, discrete);
        const piece = parts.pieces[index];
        piece.node.style.opacity = String(.55 + entered * .45);
        piece.highlight.style.opacity = String(state.source);
        const y = parts.wireStart + (g.xTop - parts.wireStart) * state.travel;
        lane.wire.setAttribute("y2", String(y));
        lane.pulse.setAttribute("y1", String(Math.max(parts.wireStart, y - 18)));
        lane.pulse.setAttribute("y2", String(y));
        lane.pulse.style.opacity = state.pulse ? ".9" : "0";
        const crossing = state.pulse ? clamp(1 - Math.abs(y - (g.wTop + g.wH / 2)) / (g.wH / 2 + 14)) : 0;
        lane.glow.style.opacity = String(crossing * .85);
        lane.cells.forEach((cell, dimension) => { cell.style.opacity = String(clamp(state.fill * DIMENSIONS - dimension)); });
      });
      parts.brackets.forEach((bracket) => { bracket.style.opacity = String(.3 + resolution * .7); });
      parts.positions.forEach((label) => { label.style.opacity = String(.5 + resolution * .5); });
    },

    carrierEntry: (stageRect) => axisFrame(stageRect),

    carrierFrame(local, stageRect, discrete) {
      return axisFrame(stageRect, discrete ? 1 : phase(local, .1, .34));
    },

    carrierEmphasis: encodingResolution,
  };
}
