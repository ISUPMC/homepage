// One technically meaningful line crosses the stage. Each scene supplies its own
// measured frame; near a boundary the carrier travels to the next scene's entry.
import { CARRIER_ARRIVALS, CARRIER_HANDOFF_STARTS, CARRIER_TRAVEL_STARTS } from "./progress.js";
import { arriveFrame, contractFrame, frameLength, travelFrame, viewportLineGeometry } from "./frames.js";

// Between scenes the line draws into its head while the old scene is still in
// view, the head travels while the old scene fades out and the next fades in,
// and the line extends into its new place once that scene is in view.

// The line is drawn exactly where its scene measures it on every frame, so it
// moves with the drawings instead of trailing them.
export function createCarrier(element, stage, scenes) {
  const head = element.querySelector(".carrier-head");

  function handoff(index, local, frame, stageRect) {
    const scene = scenes[index];
    const previous = scenes[index - 1];
    const next = scenes[index + 1];
    const { travelled, arrived } = CARRIER_ARRIVALS[index];
    const contract = CARRIER_HANDOFF_STARTS[index];
    const travel = CARRIER_TRAVEL_STARTS[index];
    if (previous && local < travelled) {
      return travelFrame(previous.carrierFrame(1, stageRect, false), scene.carrierEntry(stageRect), .5 + .5 * local / travelled);
    }
    if (previous && local < arrived) {
      const reach = frameLength(scene.carrierFrame(arrived, stageRect, false));
      return arriveFrame(frame, (local - travelled) / (arrived - travelled), reach);
    }
    if (next && local > travel) return travelFrame(frame, next.carrierEntry(stageRect), .5 * (local - travel) / (1 - travel));
    if (next && local > contract) return contractFrame(frame, (local - contract) / (travel - contract));
    return frame;
  }

  return {
    render(state, discrete) {
      const stageRect = stage.getBoundingClientRect();
      scenes.forEach((scene) => scene.align?.(stageRect));
      const scene = scenes[state.index];
      let frame = scene.carrierFrame(state.local, stageRect, discrete);
      if (!discrete) frame = handoff(state.index, state.local, frame, stageRect);
      const emphasis = scene.carrierEmphasis(state.local, discrete);
      element.style.opacity = scene.carrierOpacity?.(state.local, discrete) ?? "";
      const geometry = viewportLineGeometry(frame, stageRect.width, stageRect.height);
      element.style.left = `${geometry.left}px`;
      element.style.top = `${geometry.top}px`;
      element.style.width = `${geometry.length}px`;
      element.style.height = `${2 + emphasis}px`;
      element.style.transform = `rotate(${geometry.angle}deg)`;
      head.dataset.filled = String(emphasis > .5);
    },
  };
}
