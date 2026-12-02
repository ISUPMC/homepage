import { phase } from "../math.js";
import { frameFromPixels, lerpFrame } from "../frames.js";
import { appendListItems } from "../dom.js";

// Short stage labels; the full taxonomy names become their titles.
const AREA_LABELS = Object.freeze(["Networks", "Systems", "Architecture", "Model theory", "Inference", "Evaluation"]);

export function collectiveStaging(local, reduced = false) {
  return { arrival: reduced ? 1 : phase(local, .04, .58), terminal: reduced ? 1 : phase(local, .08, .62) };
}

// The journey resolves to the society. The record rail stays visibly empty:
// no member or work records are invented.
export function createCollectiveScene(root, researchAreas) {
  const title = root.querySelector(".collective-title");
  const areasVisual = root.querySelector("#research-areas-visual");
  const rail = root.querySelector(".member-rail");
  const railHeading = rail.querySelector(".empty-record b");
  appendListItems(areasVisual.querySelector("[data-research-areas]"), AREA_LABELS);
  const areas = [...areasVisual.querySelectorAll("li")];
  areas.forEach((item, index) => { item.title = researchAreas[index]; });

  // Down the rail's left rule, ending at the Members heading.
  function path(stageRect) {
    const railRect = rail.getBoundingClientRect();
    const heading = railHeading.getBoundingClientRect();
    const endY = Math.min(railRect.bottom, heading.bottom + 12);
    const entry = frameFromPixels(railRect.left, railRect.top, railRect.left, railRect.top + 6, stageRect);
    return [entry, frameFromPixels(railRect.left, railRect.top, railRect.left, endY, stageRect)];
  }

  return {
    layers: [root],

    render(local, discrete) {
      const pose = collectiveStaging(local, discrete);
      title.style.transform = `translateY(${(1 - pose.arrival) * 22}px)`;
      title.style.opacity = String(.62 + pose.arrival * .38);
      areas.forEach((area, index) => {
        const reveal = discrete ? 1 : phase(local, .12 + index * .045, .40 + index * .04);
        area.style.opacity = String(.25 + reveal * .75);
        area.style.transform = `translateX(${(1 - reveal) * 8}px)`;
      });
    },

    carrierEntry(stageRect) {
      return path(stageRect)[0];
    },

    carrierFrame(local, stageRect, discrete) {
      const [entry, full] = path(stageRect);
      return lerpFrame(entry, full, collectiveStaging(local, discrete).terminal);
    },

    carrierEmphasis(local, discrete) {
      return collectiveStaging(local, discrete).terminal;
    },
  };
}
