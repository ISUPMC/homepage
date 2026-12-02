import { clamp, smoothstep } from "../math.js";
import { frameAlongPath, svgFrame } from "../frames.js";
import { svg } from "../dom.js";

const TOKEN_COUNT = 6;
const DIMENSIONS = 5;
const FALLBACK_FRAME = Object.freeze({ x1: 19, y1: 53, x2: 81, y2: 53 });
// The same authored glyphs as Encoding's six columns, shown lighter as V.
const VALUE_SHADES = Object.freeze([
  [.82,.34,.61,.45,.94], [.43,.76,.35,.86,.55],
  [.64,.92,.42,.73,.31], [.35,.61,.88,.42,.79],
  [.91,.54,.72,.32,.62], [.56,.33,.83,.65,.92],
]);

// Q and the carrier share one eased scan across the six ordered positions.
export function attentionScanState(local, tokenCount = TOKEN_COUNT, discrete = false) {
  const count = Math.max(1, tokenCount);
  const progress = discrete ? 1 : clamp((clamp(local) - 0.08) / 0.74);
  const scaled = progress * (count - 1);
  const segment = count < 2 ? 0 : Math.min(count - 2, Math.floor(scaled));
  const eased = count < 2 ? 0 : smoothstep(scaled - segment);
  const column = segment + eased;
  const active = Math.min(count - 1, Math.round(column));
  return { progress, column, active, revealed: active };
}

// Scores (Q against K, later keys masked), then V, then the output Z; the
// three share the six positions. The geometry is laid out with the positions
// as rows and the three blocks side by side. A tall screen draws it transposed:
// the positions become columns and the blocks stack, so the plate fills a phone.
export function attentionGeometry(tall) {
  const g = tall
    ? { box: [1000, 600], cell: 72, pitch: 80, gridLeft: 62, top: 66, vCell: 28, vPitch: 34, gap: 31, size: 19, math: 26 }
    : { box: [920, 430], cell: 44, pitch: 50, gridLeft: 150, top: 104, vCell: 26, vPitch: 30, gap: 30, size: 12, math: 18 };
  const span = (count, pitch, cell) => (count - 1) * pitch + cell;
  g.transposed = Boolean(tall);
  g.gridRight = g.gridLeft + span(TOKEN_COUNT, g.pitch, g.cell);
  g.times = g.gridRight + g.gap;
  g.vLeft = g.times + g.gap;
  g.vRight = g.vLeft + span(DIMENSIONS, g.vPitch, g.vCell);
  g.equals = g.vRight + g.gap;
  g.zLeft = g.equals + g.gap;
  g.zRight = g.zLeft + span(DIMENSIONS, g.vPitch, g.vCell);
  g.rows = Array.from({ length: TOKEN_COUNT }, (_, row) => g.top + row * g.pitch);
  g.bottom = g.rows.at(-1) + g.cell;
  return g;
}

// A causal schematic: query n can use keys and values 1 to n, drawn in one
// uniform style. It does not encode numerical attention weights.
export function createAttentionScene(root) {
  const view = root.querySelector(".scene-view");
  const diagram = root.querySelector(".attention-plate");
  let tall;
  let g;
  let parts;

  // Plate coordinates: `across` runs through the three blocks, `along` through
  // the six positions. Transposed, across is drawn down and along to the right.
  const point = (across, along) => (g.transposed ? [along, across] : [across, along]);
  const box = (across, along, width, height) => {
    const [x, y] = point(across, along);
    return g.transposed ? { x, y, width: height, height: width } : { x, y, width, height };
  };
  const set = (node, attributes) => Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, String(value)));

  function build(isTall) {
    tall = isTall;
    g = attentionGeometry(tall);
    diagram.replaceChildren();
    diagram.setAttribute("viewBox", `0 0 ${point(...g.box).join(" ")}`);
    const add = (parent, tag, attributes, text) => parent.appendChild(svg(tag, attributes, text));
    const band = add(diagram, "rect", { class: "query-band", ...box(g.gridLeft - 8, g.top, g.zRight - g.gridLeft + 16, g.pitch) });
    // Text sits on a plate point; its baseline is centred there.
    const label = (across, along, text, cls = "axis-label", anchor = "middle", size = g.size) => {
      const [x, y] = point(across, along);
      return add(diagram, "text", { class: cls, x, y: y + size * .35, "text-anchor": anchor, "font-size": size }, text);
    };
    const ordinal = (index) => String(index + 1).padStart(2, "0");
    const centre = (g.top + g.bottom) / 2;
    const gutter = g.top - (tall ? 36 : 48);
    // Block names: above each block, or beside it when the blocks stack.
    label(tall ? g.gridLeft - 14 : (g.gridLeft + g.gridRight) / 2, gutter, "Q · K", "matrix-name", "middle", g.math);
    label((g.vLeft + g.vRight) / 2, gutter, "V", "matrix-name", "middle", g.math);
    label((g.zLeft + g.zRight) / 2, gutter, "Z", "matrix-name", "middle", g.math);
    label(g.times, centre, "×", "operator", "middle", g.math);
    label(g.equals, centre, "=", "operator", "middle", g.math);

    const tokens = g.rows.map((along, row) => label(g.gridLeft - (tall ? 14 : 12), along + g.cell / 2, ordinal(row), "attention-token", tall ? "middle" : "end"));
    const keys = g.rows.map((_, col) => label(g.gridLeft + col * g.pitch + g.cell / 2, g.top - (tall ? 12 : 14), ordinal(col), "axis-label", tall ? "end" : "middle"));
    const scores = g.rows.map((along, row) => g.rows.map((_, col) => {
      const across = g.gridLeft + col * g.pitch;
      const cell = box(across, along, g.cell, g.cell);
      if (col > row) {
        add(diagram, "path", { class: "mask", d: `M${cell.x} ${cell.y + g.cell}L${cell.x + g.cell} ${cell.y}` });
        return add(diagram, "rect", { class: "score is-masked", ...cell });
      }
      return add(diagram, "rect", { class: "score", ...cell });
    }));
    const matrix = (left, shades, cls) => g.rows.map((along, row) => {
      const group = add(diagram, "g", { class: cls });
      for (let d = 0; d < DIMENSIONS; d += 1) {
        const cell = add(group, "rect", { class: "cell", ...box(left + d * g.vPitch, along, g.vCell, g.cell) });
        if (shades) cell.setAttribute("fill-opacity", (.08 + shades[row][d] * .42).toFixed(2));
      }
      add(group, "rect", { class: "row-frame", ...box(left - 3, along - 3, g.vRight - g.vLeft + 6, g.cell + 6) });
      return group;
    });
    const values = matrix(g.vLeft, VALUE_SHADES, "value-row");
    const outputs = matrix(g.zLeft, null, "output-row");
    // One rule beside the values the current query can use.
    const valueSpan = add(diagram, "line", { class: "value-span" });
    parts = { band, tokens, keys, scores, values, outputs, valueSpan };
  }

  function ensureLayout() {
    const rect = view.getBoundingClientRect();
    const isTall = rect.height > rect.width * 0.95;
    if (isTall !== tall) build(isTall);
  }

  // One rule per query, beside its cells, reaching as far as its causal prefix.
  function rowPath(stageRect) {
    ensureLayout();
    return g.rows.map((along, row) => {
      const rule = along + g.cell + 4;
      return svgFrame(diagram, ...point(g.gridLeft, rule), ...point(g.gridLeft + row * g.pitch + g.cell, rule), stageRect, FALLBACK_FRAME);
    });
  }

  build(false);

  return {
    layers: [root],

    render(local, discrete) {
      ensureLayout();
      const scan = attentionScanState(local, TOKEN_COUNT, discrete);
      const { column, active, revealed } = scan;
      set(parts.band, box(g.gridLeft - 8, g.top - (g.pitch - g.cell) / 2 + column * g.pitch, g.zRight - g.gridLeft + 16, g.pitch));
      parts.tokens.forEach((token, row) => token.classList.toggle("is-active", row === active));
      parts.keys.forEach((key, col) => key.classList.toggle("is-active", col <= revealed));
      parts.scores.forEach((cells, row) => cells.forEach((cell, key) => {
        const visible = key <= row && row <= revealed;
        cell.classList.toggle("is-visible", visible);
        cell.classList.toggle("is-current", visible && row === active);
      }));
      parts.values.forEach((row, index) => row.classList.toggle("is-active", index <= revealed));
      const [x1, y1] = point(g.vLeft - 8, g.top);
      const [x2, y2] = point(g.vLeft - 8, g.rows[revealed] + g.cell);
      set(parts.valueSpan, { x1, y1, x2, y2 });
      parts.outputs.forEach((row, index) => {
        row.classList.toggle("is-filled", index <= revealed);
        row.classList.toggle("is-active", index === active);
      });
    },

    carrierEntry(stageRect) {
      return rowPath(stageRect)[0];
    },

    carrierFrame(local, stageRect, discrete) {
      const path = rowPath(stageRect);
      return frameAlongPath(path, attentionScanState(local, path.length, discrete).progress);
    },

    carrierEmphasis() {
      return 0;
    },
  };
}
