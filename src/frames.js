// Carrier frames are line segments {x1, y1, x2, y2} in stage percentages.
// Scenes measure their own geometry into frames; the carrier interpolates them.
import { clamp, lerp, smoothstep } from "./math.js";

export function lerpFrame(current, next, t) {
  return Object.fromEntries(Object.keys(current).map((key) => [key, lerp(current[key], next[key], t)]));
}

// Eased; callers whose progress is already eased use lerpFrame instead.
export function interpolateFrame(current, next, progress) {
  return lerpFrame(current, next, smoothstep(progress));
}

export function frameAlongPath(frames, progress) {
  if (!Array.isArray(frames) || frames.length === 0) return null;
  if (frames.length === 1) return { ...frames[0] };
  const scaled = clamp(progress) * (frames.length - 1);
  const index = Math.min(frames.length - 2, Math.floor(scaled));
  return interpolateFrame(frames[index], frames[index + 1], scaled - index);
}

const headPoint = ({ x2, y2 }) => ({ x1: x2, y1: y2, x2, y2 });
const startPoint = ({ x1, y1 }) => ({ x1, y1, x2: x1, y2: y1 });

export function frameLength(frame) {
  return Math.hypot(frame.x2 - frame.x1, frame.y2 - frame.y1);
}

// Leaving a scene: the line draws into its head.
export function contractFrame(frame, progress) {
  return interpolateFrame(frame, headPoint(frame), progress);
}

// Between scenes the head travels as a point to where the next frame starts.
export function travelFrame(from, to, progress) {
  return interpolateFrame(headPoint(from), startPoint(to), progress);
}

// Arriving in a scene: the line extends from where its frame starts. It
// reaches `reach` (its frame's length when the extension ends), so a line the
// scene is already growing is never held back.
export function arriveFrame(frame, progress, reach = frameLength(frame)) {
  const length = frameLength(frame);
  const t = length > 0 ? clamp(smoothstep(clamp(progress)) * reach / length) : 1;
  return lerpFrame(startPoint(frame), frame, t);
}

export function viewportLineGeometry(frame, viewportWidth, viewportHeight) {
  const x1 = (frame.x1 / 100) * viewportWidth;
  const y1 = (frame.y1 / 100) * viewportHeight;
  const x2 = (frame.x2 / 100) * viewportWidth;
  const y2 = (frame.y2 / 100) * viewportHeight;
  const dx = x2 - x1;
  const dy = y2 - y1;
  return {
    left: x1,
    top: y1,
    length: Math.hypot(dx, dy),
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
    x2,
    y2,
  };
}

export function frameFromPixels(x1, y1, x2, y2, stageRect) {
  return {
    x1: ((x1 - stageRect.left) / stageRect.width) * 100,
    y1: ((y1 - stageRect.top) / stageRect.height) * 100,
    x2: ((x2 - stageRect.left) / stageRect.width) * 100,
    y2: ((y2 - stageRect.top) / stageRect.height) * 100,
  };
}

export function verticalFrame(boundaryX, extentRect, stageRect) {
  return frameFromPixels(boundaryX, extentRect.top, boundaryX, extentRect.bottom, stageRect);
}

export function horizontalFrame(extentRect, y, stageRect) {
  return frameFromPixels(extentRect.left, y, extentRect.right, y, stageRect);
}

// Map two points in an SVG element's user space onto the stage.
export function svgFrame(element, x1, y1, x2, y2, stageRect, fallback) {
  const matrix = element.getScreenCTM();
  if (!matrix) return { ...fallback };
  const start = new DOMPoint(x1, y1).matrixTransform(matrix);
  const end = new DOMPoint(x2, y2).matrixTransform(matrix);
  return frameFromPixels(start.x, start.y, end.x, end.y, stageRect);
}
