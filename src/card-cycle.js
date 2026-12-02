import { clamp, smoothstep } from "./math.js";

export const CARD_CYCLE_MS = 3600;

// A note's eligibility window within its scene's local progress.
export function spotlightCardState(local, discrete = false, timing = {}) {
  const bounded = clamp(local);
  const hasRevealStart = Number.isFinite(timing.revealStart);
  const revealStart = hasRevealStart ? timing.revealStart : 0.16;
  const retireEnd = Number.isFinite(timing.retireEnd) ? timing.retireEnd : 1;
  if (discrete) {
    const discreteStart = hasRevealStart ? revealStart : 0;
    const visible = bounded >= discreteStart && bounded <= retireEnd;
    return { opacity: visible ? 1 : 0, reveal: bounded >= discreteStart ? 1 : 0 };
  }
  const revealEnd = Number.isFinite(timing.revealEnd) ? timing.revealEnd : revealStart + 0.12;
  const retireStart = Number.isFinite(timing.retireStart) ? timing.retireStart : 0.88;
  const revealSpan = Math.max(0.02, revealEnd - revealStart);
  const retireSpan = Math.max(0.02, retireEnd - retireStart);
  const reveal = smoothstep((bounded - revealStart) / revealSpan);
  const retire = 1 - smoothstep((bounded - retireStart) / retireSpan);
  return {
    opacity: reveal * retire,
    reveal,
  };
}

export function floatingCardCapacity(width, height) {
  // A phone on its side has room for one slip, beside the drawing.
  if (height <= 520 || (height <= 600 && width <= 900 && width > height)) return 1;
  if (width <= 620) return 2;
  if (width < 1180 || height <= 600) return 2;
  return 3;
}

export function floatingCardPage(total, capacity, step) {
  const boundedCapacity = Math.max(1, capacity);
  if (total <= 0) return [];
  const start = ((step % total) + total) % total;
  return Array.from(
    { length: Math.min(boundedCapacity, total) },
    (_, index) => (start + index) % total,
  );
}

// Shuffle a complete pool once per round, rather than repeatedly picking with
// replacement and leaving some notes unseen. The seed is cosmetic, not security.
export function shuffledCardOrder(total, seed) {
  const order = Array.from({ length: Math.max(0, Math.floor(total)) }, (_, index) => index);
  let state = Math.floor(stableCardUnit(String(seed), 73) * 4294967295) || 1;
  for (let index = order.length - 1; index > 0; index -= 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const swap = (state >>> 0) % (index + 1);
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  return order;
}

export function stableCardUnit(id, channel = 0) {
  let hash = 2166136261 ^ channel;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}
