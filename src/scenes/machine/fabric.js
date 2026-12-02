import { clamp, phase, smoothstep } from "../../math.js";
import { svgFrame } from "../../frames.js";
import { setCenteredRect, setLine, svg } from "../../dom.js";

const FALLBACK_FRAME = Object.freeze({ x1: 57, y1: 17, x2: 57, y2: 83 });
// A fixed, random-looking circulation of flashes across the 32 NVLink lines.
const FABRIC_FLASH_ORDER = Object.freeze([3, 27, 7, 15, 21, 13, 17, 31, 16, 19, 1, 4, 18, 30, 25, 28, 9, 8, 23, 11, 22, 24, 5, 26, 12, 10, 20, 0, 2, 14, 29, 6]);
const FABRIC_FLASH_RANK = new Map(FABRIC_FLASH_ORDER.map((lineIndex, rank) => [lineIndex, rank]));
const GPU_POSITIONS = [
  [100, 90], [240, 90], [380, 90], [520, 90],
  [100, 410], [240, 410], [380, 410], [520, 410],
];
const SWITCH_POSITIONS = [[100, 250], [240, 250], [380, 250], [520, 250]];

export function completeBipartiteLinks(leftCount, rightCount) {
  return Array.from({ length: leftCount }, (_, left) =>
    Array.from({ length: rightCount }, (_, right) => ({ left, right })),
  ).flat();
}

export function fabricLineState(phaseProgress, lineIndex, flashRank, discrete = false) {
  if (discrete) return { base: 1, flash: 0, active: true };
  const progress = clamp(phaseProgress);
  const baseStart = (lineIndex / 32) * 0.28;
  const base = smoothstep(clamp((progress - baseStart) / 0.1));
  const flashStart = 0.36 + (flashRank / 32) * 0.48;
  const flashIn = smoothstep(clamp((progress - flashStart) / 0.03));
  const flashOut = smoothstep(clamp((progress - (flashStart + 0.04)) / 0.04));
  const flash = flashIn * (1 - flashOut);
  return { base, flash, active: base > 0.55 };
}

export function fabricStaging(local, reduced = false) {
  const t = clamp((local - .18) / .22);
  const collective = reduced ? 1 : phase(t, .35, .50);
  return {
    reveal: reduced ? 1 : phase(t, 0, .16),
    corridor: reduced ? 0 : phase(t, .16, .34) * (1 - collective),
    collective,
    ring: reduced ? 1 : phase(t, .46, .76),
    result: reduced ? 1 : phase(t, .76, .83),
  };
}

function appendNode(parent, className, x, y, width, height, label) {
  const group = svg("g", { class: className, transform: `translate(${x} ${y})` });
  const rect = svg("rect");
  setCenteredRect(rect, width, height);
  group.append(rect, svg("text", {}, label));
  parent.append(group);
  return group;
}

// HGX-style reference: eight GPUs fully connected to four NVSwitches, with a
// separately identified logical NCCL AllReduce ring.
export function createFabric(section) {
  const diagram = section.querySelector("#fabric-diagram");
  const linkLayer = diagram.querySelector("#nvlink-lines");
  const nodeLayer = diagram.querySelector("#fabric-nodes");
  const ncclPanel = diagram.querySelector("#nccl-panel");
  const links = [];
  const rankNodes = [];

  completeBipartiteLinks(GPU_POSITIONS.length, SWITCH_POSITIONS.length).forEach(({ left: gpuIndex, right: switchIndex }) => {
    const [gpuX, gpuY] = GPU_POSITIONS[gpuIndex];
    const [switchX, switchY] = SWITCH_POSITIONS[switchIndex];
    const line = svg("line");
    setLine(line, gpuX, gpuY < switchY ? gpuY + 24 : gpuY - 24, switchX, switchY);
    line.dataset.gpu = String(gpuIndex);
    line.dataset.switch = String(switchIndex);
    linkLayer.append(line);
    links.push(line);
  });
  GPU_POSITIONS.forEach(([x, y], index) => appendNode(nodeLayer, "gpu-node", x, y, 82, 48, `GPU${index}`));
  SWITCH_POSITIONS.forEach(([x, y], index) => appendNode(nodeLayer, "switch-node", x, y, 96, 42, `NVSW${index}`));

  const ring = svg("path", { class: "nccl-orbit", d: "M815 140A110 110 0 1 1 814.9 140" });
  const trace = svg("path", { class: "nccl-trace", d: ring.getAttribute("d"), pathLength: "1" });
  ncclPanel.append(ring, trace);
  for (let index = 0; index < 8; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / 8;
    rankNodes.push(appendNode(ncclPanel, "rank-node", 815 + Math.cos(angle) * 110, 250 + Math.sin(angle) * 110, 38, 30, `R${index}`));
  }
  const title = svg("text", { class: "nccl-title", x: "815", y: "238" }, "NCCL ALLREDUCE");
  const result = svg("text", { class: "nccl-result", x: "815", y: "266" }, "RESULT / EVERY RANK");
  ncclPanel.append(title, result);

  // Portrait keeps the topology and ring in one column and pans toward the ring.
  function layout(focus) {
    const compact = window.innerWidth <= 620;
    diagram.style.overflow = compact ? "hidden" : "visible";
    if (compact) {
      diagram.setAttribute("viewBox", `${70 * focus} ${380 * focus} ${620 - 140 * focus} ${800 - 390 * focus}`);
      linkLayer.setAttribute("transform", "translate(-31 -65) scale(1.1)");
      nodeLayer.setAttribute("transform", "translate(-31 -65) scale(1.1)");
      ncclPanel.setAttribute("transform", "translate(-474 360) scale(0.95)");
      title.setAttribute("y", "110");
      result.setAttribute("y", "390");
    } else {
      diagram.setAttribute("viewBox", "0 0 1000 520");
      linkLayer.removeAttribute("transform");
      nodeLayer.removeAttribute("transform");
      ncclPanel.removeAttribute("transform");
      title.setAttribute("y", "238");
      result.setAttribute("y", "266");
    }
  }

  return {
    render(local, discrete, alpha) {
      const pose = fabricStaging(local, discrete);
      const compactFocus = discrete || window.innerWidth > 620 ? 0 : phase((local - .18) / .22, .48, .80);
      layout(compactFocus);
      const reveal = discrete ? 1 : smoothstep(clamp((local - 0.18) / 0.07));
      section.style.opacity = String(alpha);
      section.style.transform = `translateY(${(1 - reveal) * 14}px)`;
      const linePhase = discrete ? 1 : clamp((local - .18) / .22);
      links.forEach((line, index) => {
        const state = fabricLineState(linePhase, index, FABRIC_FLASH_RANK.get(index), discrete);
        line.classList.toggle("is-active", state.active);
        line.classList.toggle("is-flashing", state.flash > .06);
        line.style.opacity = String(.1 + state.base * .7 + state.flash * .2);
        line.style.strokeWidth = state.flash > .06 ? String(1.4 + state.flash * .9) : "";
      });
      const leftContextFade = discrete ? 1 : smoothstep(clamp((local - .29) / .06));
      ncclPanel.style.opacity = String(pose.collective);
      const panned = 1 - phase(compactFocus, 0, .45);
      linkLayer.style.opacity = String((1 - leftContextFade * .72) * panned);
      nodeLayer.style.opacity = String(discrete ? 1 : (1 - pose.collective * .45) * panned);
      trace.style.strokeDashoffset = String(1 - pose.ring);
      rankNodes.forEach((node, index) => node.classList.toggle("is-resolved", discrete || pose.ring >= (index + 1) / 8));
      result.style.opacity = String(pose.result);
    },

    // The GPU and NVSwitch topology on screen, where the server's outline lands.
    topologyRect() {
      return nodeLayer.getBoundingClientRect();
    },

    // A baseline guide under the topology; the carrier enters short and extends.
    carrierPath(stageRect) {
      const [x1, y1, x2, y2] = window.innerWidth <= 620 ? [70, 770, 550, 770] : [70, 470, 930, 470];
      const full = svgFrame(diagram, x1, y1, x2, y2, stageRect, FALLBACK_FRAME);
      return [{ ...full, x2: full.x1 + (full.x2 - full.x1) * .08 }, full];
    },
  };
}
