import { clamp, phase } from "../math.js";
import { svgFrame } from "../frames.js";
import { svg } from "../dom.js";

const ROWS = 6;
const DIMENSIONS = 5;
const FALLBACK_FRAME = Object.freeze({ x1: 40, y1: 30, x2: 40, y2: 70 });

export function actionStaging(local, reduced = false) {
  return { approach: reduced ? 1 : phase(local, .08, .62), boundary: reduced ? 1 : phase(local, .45, .64) };
}

// The output Z from Attention moves up to a responsibility boundary. Past it
// is a review step, and the use that only a person can allow stays empty.
// Z travels `across` the plate and its six positions run `along` it. A tall
// screen draws the plate transposed, as Attention does: Z's positions are
// columns and it moves down to the boundary. The gate and slot are screen boxes.
function geometry(tall) {
  const g = tall
    ? { box: [600, 900], cellW: 28, pitch: 34, cellH: 72, rowPitch: 80, top: 66, start: 60, boundary: 400, gate: [66, 470, 468, 176], use: [216, 742, 168, 76], size: 19, title: 34 }
    : { box: [1000, 440], cellW: 26, pitch: 30, cellH: 36, rowPitch: 44, top: 90, start: 90, boundary: 470, gate: [530, 170, 260, 124], use: [850, 206, 110, 52], size: 12, title: 22 };
  g.transposed = Boolean(tall);
  g.width = (DIMENSIONS - 1) * g.pitch + g.cellW;
  g.bottom = g.top + (ROWS - 1) * g.rowPitch + g.cellH;
  return g;
}

// Reaching the boundary is not an approval or a release.
export function createActionScene(root) {
  const view = root.querySelector(".scene-view");
  const diagram = root.querySelector(".review-plate");
  let tall;
  let g;
  let parts;

  const point = (across, along) => (g.transposed ? [along, across] : [across, along]);

  function build(isTall) {
    tall = isTall;
    g = geometry(tall);
    diagram.replaceChildren();
    diagram.setAttribute("viewBox", `0 0 ${g.box[0]} ${g.box[1]}`);
    const add = (parent, tag, attributes, text) => parent.appendChild(svg(tag, attributes, text));
    const output = add(diagram, "g", { class: "result-stack" });
    const [nameX, nameY] = point(g.width / 2, tall ? -36 : -16);
    add(output, "text", { class: "matrix-name", x: nameX, y: nameY + (tall ? (g.title - 8) * .35 : 0), "text-anchor": "middle", "font-size": tall ? g.title - 8 : g.title - 4 }, "Z");
    const rows = Array.from({ length: ROWS }, (_, row) => {
      const group = add(output, "g", { class: "result-row" });
      for (let d = 0; d < DIMENSIONS; d += 1) {
        const [x, y] = point(d * g.pitch, row * g.rowPitch);
        add(group, "rect", { x, y, width: tall ? g.cellH : g.cellW, height: tall ? g.cellW : g.cellH });
      }
      return group;
    });
    const [bx1, by1] = point(g.boundary, g.top - 30);
    const [bx2, by2] = point(g.boundary, g.bottom + 30);
    const boundary = add(diagram, "line", { class: "review-boundary", x1: bx1, y1: by1, x2: bx2, y2: by2 });

    const [x, y, width, height] = g.gate;
    const pad = tall ? 28 : 18;
    const gate = add(diagram, "g", { class: "action-gate" });
    gate.dataset.authorized = "false";
    add(gate, "rect", { class: "gate-frame", x, y, width, height });
    add(gate, "text", { class: "gate-title", x: x + pad, y: y + pad + g.title * .78, "font-size": g.title }, "VERIFY");
    // The decision belongs to a person: its box stays unticked.
    const checkY = y + height - pad - g.size - 2;
    add(gate, "rect", { class: "gate-check", x: x + pad, y: checkY, width: g.size + 2, height: g.size + 2 });
    add(gate, "text", { class: "gate-note", x: x + pad + 10 + g.size, y: checkY + g.size * .95, "font-size": g.size }, "person");
    const [ux, uy, uw, uh] = g.use;
    const link = tall
      ? `M${x + width / 2} ${y + height}V${uy}`
      : `M${x + width} ${y + height / 2}H${ux}`;
    add(diagram, "path", { class: "use-link", d: link });
    add(diagram, "rect", { class: "use-slot", x: ux, y: uy, width: uw, height: uh });
    add(diagram, "text", { class: "use-label", x: ux + uw / 2, y: uy + uh / 2 + g.size * .35, "text-anchor": "middle", "font-size": g.size }, "use");
    parts = { output, rows, boundary, gate };
  }

  function ensureLayout() {
    const rect = view.getBoundingClientRect();
    const isTall = rect.height > rect.width * 0.95;
    if (isTall !== tall) build(isTall);
  }

  // The output's leading edge, from where it starts to the boundary.
  function edgeX(approach) {
    const from = g.start + g.width + 4;
    return from + (g.boundary - from) * approach;
  }

  function edgeFrame(stageRect, approach) {
    ensureLayout();
    const edge = edgeX(approach);
    return svgFrame(diagram, ...point(edge, g.top - 30), ...point(edge, g.bottom + 30), stageRect, FALLBACK_FRAME);
  }

  build(false);

  return {
    layers: [root],

    render(local, discrete) {
      ensureLayout();
      const pose = actionStaging(local, discrete);
      parts.output.setAttribute("transform", `translate(${point(Number((edgeX(pose.approach) - 4 - g.width).toFixed(2)), g.top).join(" ")})`);
      parts.rows.forEach((row, index) => {
        row.style.opacity = String(discrete ? 1 : .15 + clamp(phase(local, .04 + index * .07, .29 + index * .07)) * .85);
      });
      parts.boundary.classList.toggle("is-reached", pose.boundary >= .99);
      parts.gate.style.opacity = String(.45 + pose.boundary * .55);
      parts.gate.dataset.authorized = "false";
    },

    carrierEntry(stageRect) {
      return edgeFrame(stageRect, 0);
    },

    carrierFrame(local, stageRect, discrete) {
      return edgeFrame(stageRect, actionStaging(local, discrete).approach);
    },

    carrierEmphasis(local, discrete) {
      return actionStaging(local, discrete).boundary;
    },
  };
}
