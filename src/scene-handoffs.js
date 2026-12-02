import { BEAT_KEYS, STOPS, SCENE_TRANSITION_MS, PLAYBACK_DURATION_MS, machineProgress as machineTime } from './progress.js';
import { clamp, lerp as mix, phase } from './math.js';
import { svg } from './dom.js';

// Matched outlines only where both views keep the drawings they were fitted to:
// the selected rack into the first NVSwitch, the kernel listing into Encoding's
// inputs, and Review's boundary into the member rail.
const HANDOFFS = Object.freeze({
  2: { name: 'code-encoding', source: '.execution-grid', outRoot: '.execution-section', target: '.embedding-inputs', edge: 'left', targetEdge: 'bottom' },
  5: { name: 'responsibility-people', source: '.review-boundary', target: '.member-rail', edge: 'right', targetEdge: 'left' },
});
const semantic = Object.entries(HANDOFFS).map(([from, config]) => {
  const index = Number(from);
  const ms = SCENE_TRANSITION_MS[index];
  return {
    ...config, from: index, to: index + 1,
    start: STOPS[index + 1] - (index === 2 ? 500 : ms) / PLAYBACK_DURATION_MS,
    // Finish at the existing fade-in endpoint: earlier cleanup resurrects the
    // departing layer or dims the arriving scene for a frame.
    end: STOPS[index + 1] + .5 * ms / PLAYBACK_DURATION_MS,
  };
});
// Inside Machine: the rack's outline becomes a named switch, not an empty frame.
const internal = [
  { name: 'rack-fabric', start: machineTime(.148), end: machineTime(.206), source: '.facility-rack.is-selected', target: '#fabric-nodes .switch-node rect', outRoot: '.facility-section', inRoot: '.fabric-section' },
];

export function handoffAt(progress, reduced = false) {
  if (reduced) return null;
  const handoff = [...semantic, ...internal].find(h => progress > h.start && progress < h.end);
  return handoff ? { ...handoff, t: (progress - handoff.start) / (handoff.end - handoff.start) } : null;
}

const corners = r => [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]];
const lerpPoints = (a, b, t) => a.map((p, i) => p.map((v, axis) => mix(v, b[i][axis], t)));
const contour = points => `M${points.map(p => p.join(' ')).join('L')}Z`;

// A short-lived matched outline carries an existing object between its two
// rendered coordinate systems. No second clock, duplicate scene, or scene-wide
// camera is introduced. Temporary styles are restored before the next render.
export function createSceneHandoffs(stage) {
  const layer = svg('svg', { class: 'scene-handoff', 'aria-hidden': 'true' });
  const outline = svg('path', { class: 'handoff-outline' });
  const label = svg('text', { class: 'handoff-label', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
  layer.append(outline, label);
  stage.append(layer);
  layer.style.display = 'none';
  const saved = [];
  const q = selector => stage.querySelector(selector);
  const set = (element, property, value) => {
    saved.push([element, property, element.style.getPropertyValue(property)]);
    element.style.setProperty(property, value);
  };
  const reset = () => {
    for (const [element, property, value] of saved.reverse()) {
      if (value) element.style.setProperty(property, value);
      else element.style.removeProperty(property);
    }
    saved.length = 0;
    layer.style.display = 'none';
    delete stage.dataset.handoff;
  };
  const bounds = element => element.getBoundingClientRect();

  // The arriving view opens outward from the object that carried the handoff.
  function reveal(root, target, t) {
    const r = bounds(root), b = bounds(target);
    const shown = phase(t, .24, .92);
    const inset = [b.top - r.top, r.right - b.right, r.bottom - b.bottom, b.left - r.left];
    const dimensions = [r.height, r.width, r.height, r.width];
    set(root, 'clip-path', `inset(${inset.map((v, i) => `${clamp(v / dimensions[i]) * 100 * (1 - shown)}%`).join(' ')})`);
  }

  // One edge of a box as a degenerate quad; the member rail ends at its heading.
  function edge(points, side, target = false) {
    if (side === 'bottom') return [points[3], points[2], points[2], points[3]];
    if (side === 'right') return [points[1], points[1], points[2], points[2]];
    if (target) {
      const r = bounds(q('.empty-record b'));
      return [points[0], points[0], [points[0][0], r.bottom + 12], [points[0][0], r.bottom + 12]];
    }
    return [points[0], points[0], points[3], points[3]];
  }

  function render(progress, reduced) {
    const h = handoffAt(progress, reduced);
    if (!h) return;
    const { t } = h;
    const scene = index => q(`[data-scene="${BEAT_KEYS[index]}"]`);
    const out = 1 - phase(t, .16, .64);
    const incoming = h.name === 'code-encoding' ? phase(t, .35, .72) : phase(t, .22, .78);
    const rect = bounds(stage);
    const local = points => points.map(([x, y]) => [x - rect.left, y - rect.top]);
    layer.setAttribute('viewBox', `0 0 ${rect.width} ${rect.height}`);
    layer.style.display = 'block';
    stage.dataset.handoff = h.name;

    const outRoot = h.outRoot ? q(h.outRoot) : scene(h.from);
    const inRoot = h.inRoot ? q(h.inRoot) : scene(h.to);
    if (h.from !== undefined && h.outRoot) {
      set(scene(h.from), 'visibility', 'visible');
      set(scene(h.from), 'opacity', '1');
    }
    set(outRoot, 'visibility', 'visible'); set(outRoot, 'opacity', String(out));
    set(inRoot, 'visibility', 'visible'); set(inRoot, 'opacity', String(incoming));
    if (h.from !== undefined) {
      const outgoingCaption = scene(h.from).querySelector('.scene-areas');
      const incomingCaption = inRoot.querySelector('.scene-areas');
      if (outgoingCaption) set(outgoingCaption, 'opacity', String(1 - phase(t, .32, .5)));
      if (incomingCaption) set(incomingCaption, 'opacity', String(phase(t, .5, .72)));
    }

    const source = q(h.source), target = q(h.target);
    let a = h.edge ? edge(corners(bounds(source)), h.edge) : corners(bounds(source));
    let b = h.targetEdge ? edge(corners(bounds(target)), h.targetEdge, h.name === 'responsibility-people') : corners(bounds(target));
    if (h.edge && h.targetEdge) {
      // Keep two endpoints paired: a rotating rule must not open into a quad.
      a = [a[0], a[2], a[2], a[0]];
      b = [b[0], b[2], b[2], b[0]];
    }
    const travel = phase(t, .12, .9);
    const land = phase(t, .9, 1);
    const points = lerpPoints(local(a), local(b), travel);
    outline.setAttribute('d', contour(points));
    outline.style.fill = h.name === 'rack-fabric' ? 'none' : '';
    label.textContent = '';

    if (h.name === 'rack-fabric') {
      // The rack becomes the first NVSwitch: its name arrives with the outline.
      label.textContent = target.parentElement.querySelector('text').textContent;
      label.style.opacity = String(phase(t, .4, .75));
      label.setAttribute('x', String(points.reduce((sum, p) => sum + p[0], 0) / 4));
      label.setAttribute('y', String(points.reduce((sum, p) => sum + p[1], 0) / 4));
      layer.style.opacity = String(1 - land);
      set(source, 'opacity', String(1 - phase(t, 0, .12)));
      const landing = target.parentElement;
      set(landing, 'opacity', String(Number(getComputedStyle(landing).opacity) * land));
      reveal(inRoot, target, t);
    } else {
      layer.style.opacity = String((1 - land) * (1 - phase(t, .65, .98)));
      // The outline stands in for the edge it carries.
      if (source instanceof SVGElement) set(source, 'opacity', '0');
      else set(source, `border-${h.edge}-color`, 'transparent');
      if (h.name === 'responsibility-people') {
        // Keep the society name intact; only the boundary changes position.
        set(q('.collective-title'), 'translate', `${24 * (1 - phase(t, .4, 1))}px 0`);
      } else {
        [...target.children].forEach((piece, index) => {
          const arrival = phase(t, .3 + index * .055, .62 + index * .065);
          set(piece, 'opacity', String(Number(getComputedStyle(piece).opacity) * arrival));
        });
      }
    }
    // The matched contour carries continuity here; suppress the generic
    // carrier's intermediate diagonal and restore it at landing.
    const carrier = q('#carrier');
    set(carrier, 'opacity', String(Number(getComputedStyle(carrier).opacity) * (1 - phase(t, 0, .12) + land)));
  }

  return { reset, render };
}
