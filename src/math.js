// Scalar easing shared by scene staging, carrier frames and handoffs.
export function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

export function smoothstep(value) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Eased 0→1 progress of `value` through the [start, end] window.
export function phase(value, start, end) {
  return smoothstep(clamp((value - start) / (end - start)));
}
