// Machine is one continuous 18 s animation cut into five reference views.
import { MACHINE_CUTS } from "../../progress.js";
import { clamp, phase, smoothstep } from "../../math.js";
import { arriveFrame, contractFrame, frameAlongPath, frameLength, lerpFrame, travelFrame } from "../../frames.js";
import { createFacility } from "./facility.js";
import { createFabric } from "./fabric.js";
import { createPackage, packageScreenState } from "./package.js";
import { createDatapath } from "./datapath.js";
import { createExecution } from "./execution.js";

const SECTIONS = Object.freeze(["facility", "fabric", "package", "logic", "execution"]);
const BOUNDS = Object.freeze([0, ...MACHINE_CUTS, 1]);
const SECTION_FADE = 0.025;

export function machineSectionAt(local) {
  const index = MACHINE_CUTS.findIndex((cut) => local < cut);
  return index < 0 ? SECTIONS.length - 1 : index;
}

function sectionAlpha(local, start, end, fade) {
  const fadeIn = start === 0 ? 1 : smoothstep(clamp((local - start) / fade));
  const fadeOut = end === 1 ? 1 : 1 - smoothstep(clamp((local - (end - fade)) / fade));
  return clamp(Math.min(fadeIn, fadeOut));
}

export function createMachineScene(root) {
  const facility = createFacility(root.querySelector(".facility-section"));
  const fabric = createFabric(root.querySelector(".fabric-section"));
  const assembly = createPackage(root.querySelector(".machine-section"));
  const datapath = createDatapath(root.querySelector(".logic-section"));
  const execution = createExecution(root.querySelector(".execution-section"));
  const sections = { facility, fabric, package: assembly, logic: datapath, execution };
  // The listing is the costly section: it draws only while visible, and once
  // more as it leaves.
  let listingShown = true;

  return {
    layers: [root],

    render(local, discrete) {
      const screen = packageScreenState(local, discrete);
      const current = machineSectionAt(local);
      document.body.dataset.machineCut = SECTIONS[current];
      const alphas = SECTIONS.map((_, index) => discrete
        ? (index === current ? 1 : 0)
        : sectionAlpha(local, BOUNDS[index], BOUNDS[index + 1], SECTION_FADE));
      facility.render(local, discrete, alphas[0]);
      fabric.render(local, discrete, alphas[1]);
      assembly.render(local, discrete, alphas[2], screen);
      datapath.render(local, discrete, alphas[3], screen);
      if (alphas[4] > 0 || listingShown) execution.render(local, discrete, alphas[4]);
      listingShown = alphas[4] > 0;
    },

    carrierEntry(stageRect) {
      return facility.carrierPath(stageRect)[0];
    },

    // Each section has its own measured path. At a cut the line draws into its
    // head while the old view is still in full view, the head travels while the
    // views cross-fade, and the line extends once the new view is in full view.
    carrierFrame(local, stageRect, discrete) {
      const paths = {};
      const path = (name) => (paths[name] ??= sections[name].carrierPath(stageRect));
      const F = SECTION_FADE;
      const fabricFrom = MACHINE_CUTS[0] + F;
      const fabricTo = MACHINE_CUTS[1] - 2 * F;
      const own = [
        (at) => facility.carrierTrace(path("facility"), at),
        (at) => lerpFrame(path("fabric")[0], path("fabric")[1], phase(at, fabricFrom, fabricTo)),
        () => path("package")[0],
        (at) => datapath.carrierTrace(path("logic"), at),
        (at) => frameAlongPath(path("execution"), execution.carrierProgress(at)),
      ];
      const current = machineSectionAt(local);

      if (discrete) return path(SECTIONS[current]).at(-1);

      // Under the zooming compute surface the line is already on the datapath;
      // the package and datapath cut has no handoff of its own.
      const screen = packageScreenState(local, discrete);
      if (screen.active && screen.zoom >= .55) return own[3](local);
      const handoff = (index) => index > 0 && index < SECTIONS.length && SECTIONS[index] !== "logic";

      const start = BOUNDS[current];
      const end = BOUNDS[current + 1];
      const entry = (index) => path(SECTIONS[index])[0];
      if (handoff(current) && local < start + F) return travelFrame(own[current - 1](start), entry(current), .5 + .5 * (local - start) / F);
      if (handoff(current) && local < start + 3 * F) {
        return arriveFrame(own[current](local), (local - start - F) / (2 * F), frameLength(own[current](start + 3 * F)));
      }
      if (handoff(current + 1) && local > end - F) return travelFrame(own[current](local), entry(current + 1), .5 * (local - end + F) / F);
      if (handoff(current + 1) && local > end - 2 * F) return contractFrame(own[current](local), (local - end + 2 * F) / F);
      return own[current](local);
    },

    carrierOpacity(local, discrete) {
      const screen = packageScreenState(local, discrete);
      return screen.active ? String(screen.carrier) : "";
    },

    carrierEmphasis() {
      return 0;
    },
  };
}

