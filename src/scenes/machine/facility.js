import { clamp, phase, smoothstep } from "../../math.js";
import { frameFromPixels, lerpFrame, verticalFrame } from "../../frames.js";

export const FACILITY_LIGHT_ORDER = Object.freeze([7, 1, 12, 4, 10, 0, 14, 6, 8, 3, 11, 5, 13, 2, 9]);
const FACILITY_LIGHT_SECOND_ORDER = Object.freeze([10, 5, 4, 11, 12, 3, 1, 8, 7, 6, 9, 14, 2, 0, 13]);
const FACILITY_LIGHT_THIRD_ORDER = Object.freeze([12, 2, 3, 0, 1, 13, 8, 10, 7, 5, 6, 4, 9, 11, 14]);
const FACILITY_LIGHT_FOURTH_ORDER = Object.freeze([3, 6, 0, 4, 1, 9, 13, 11, 8, 14, 10, 12, 7, 2, 5]);
export const FACILITY_LIGHT_SEQUENCE = Object.freeze([
  ...FACILITY_LIGHT_ORDER,
  ...FACILITY_LIGHT_SECOND_ORDER,
  ...FACILITY_LIGHT_THIRD_ORDER,
  ...FACILITY_LIGHT_FOURTH_ORDER.slice(0, 5),
]);

// Seeded editorial indicator blinks, not measured activity.
export function facilityLightState(local, pairIndex, rowIndex, discrete = false) {
  const pair = Math.max(0, Math.min(2, Math.floor(pairIndex)));
  const row = Math.max(0, Math.min(4, Math.floor(rowIndex)));
  const channel = pair * 5 + row;
  const base = 0.24 + ((channel * 7) % 5) * 0.02;
  if (discrete) return { channel, base, flash: 0, active: false };
  const t = clamp(local);
  const flash = FACILITY_LIGHT_SEQUENCE.reduce((peak, candidate, rank) => {
    if (candidate !== channel) return peak;
    const start = 0.058 + rank * 0.00228;
    const attack = smoothstep(clamp((t - start) / 0.0012));
    const release = smoothstep(clamp((t - (start + 0.0074)) / 0.0026));
    return Math.max(peak, attack * (1 - release));
  }, 0);
  return { channel, base, flash, active: flash > 0.08 };
}

export function facilityEntrance(local, discrete = false) {
  const t = clamp(local);
  if (discrete) {
    return {
      phase: "settled",
      opacity: 1,
      scale: 1,
      translateY: 0,
      contextOpacity: 1,
      trayOpacity: 1,
      aisleOpacity: 1,
      rackPairs: [1, 1, 1],
      activePair: 2,
    };
  }

  const rackPairs = [0, 0.016, 0.032].map((start) => smoothstep(clamp((t - start) / 0.02)));
  const activePair = t < 0.02 ? 0 : t < 0.036 ? 1 : 2;
  const stage = t < 0.055 ? "pairing" : t < 0.14 ? "field" : "settled";

  return {
    phase: stage,
    opacity: 1,
    scale: 1,
    translateY: 0,
    contextOpacity: 1,
    trayOpacity: 1,
    aisleOpacity: 1,
    rackPairs,
    activePair,
  };
}

export function facilityStaging(local, reduced = false) {
  return { focus: reduced ? 1 : phase(local, .07, .145), trace: reduced ? 1 : phase(local, .04, .13) };
}

export function createFacility(section) {
  const tray = section.querySelector(".facility-tray");
  const aisle = section.querySelector(".facility-aisle");
  const racks = [...section.querySelectorAll(".facility-rack")];
  const lights = racks.flatMap((rack) => [...rack.children].map((light, row) => ({
    light,
    pair: Number(rack.dataset.pair),
    row,
  })));
  const selectedRack = section.querySelector(".facility-rack.is-selected");

  return {
    render(local, discrete, alpha) {
      const entrance = facilityEntrance(local, discrete);
      const pose = facilityStaging(local, discrete);
      section.style.setProperty("--facility-focus", String(pose.focus));
      section.style.opacity = String(alpha * entrance.opacity);
      section.style.transform = `translate3d(0, ${entrance.translateY}px, 0) scale(${entrance.scale})`;
      tray.style.opacity = String(entrance.trayOpacity);
      aisle.style.opacity = String(entrance.aisleOpacity);
      racks.forEach((rack) => {
        const pair = Number(rack.dataset.pair);
        const reveal = entrance.rackPairs[pair];
        rack.style.borderColor = rack === selectedRack ? "var(--ink)" : `color-mix(in srgb, var(--ink) ${100 - pose.focus * 60}%, transparent)`;
        rack.style.visibility = discrete || pair === 0 || reveal > 0 ? "visible" : "hidden";
        rack.style.transform = `translate3d(0, ${(1 - reveal) * 14}px, 0) scale(${0.985 + reveal * 0.015})`;
      });
      lights.forEach(({ light, pair, row }) => {
        const reveal = entrance.rackPairs[pair];
        const lighting = facilityLightState(local, pair, row, discrete);
        light.classList.toggle("is-lit", lighting.active && reveal > 0.92);
        light.style.setProperty("--light-strength", String(lighting.base + lighting.flash * (1 - lighting.base)));
      });
    },

    // The selected rack's left edge grows from its top.
    carrierPath(stageRect) {
      const rackRect = selectedRack.getBoundingClientRect();
      return [
        frameFromPixels(rackRect.left, rackRect.top, rackRect.left, rackRect.top + rackRect.height * .08, stageRect),
        verticalFrame(rackRect.left, rackRect, stageRect),
      ];
    },

    carrierTrace(path, local) {
      return lerpFrame(path[0], path[1], facilityStaging(local).trace);
    },
  };
}
