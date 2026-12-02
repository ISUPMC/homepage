import { STOPS, directNavigationProgress } from './progress.js';

// Public wayfinding over the existing seven semantic beats. This does not
// change the scroll map, scene clocks, source-record IDs or Machine's 18 s.
const machine = local => STOPS[2] + (STOPS[3] - STOPS[2]) * local;
const entry = index => directNavigationProgress(STOPS[index], index);
export const CHAPTERS = Object.freeze([
  // `still`: where a paused reader lands, with the question already typed.
  { id:'intent', label:'Question', beat:0, start:STOPS[0], entry:entry(0), still:STOPS[1] * .6 },
  { id:'transport', label:'Network', beat:1, start:STOPS[1], entry:entry(1) },
  { id:'infrastructure', label:'Data center', beat:2, start:STOPS[2], entry:entry(2) },
  { id:'architecture', label:'GPU', beat:2, start:machine(.4), entry:machine(.475) },
  { id:'kernels', label:'Kernel', beat:2, start:machine(.78), entry:machine(.815) },
  { id:'encoding', label:'Encoding', beat:3, start:STOPS[3], entry:entry(3) },
  { id:'attention', label:'Attention', beat:4, start:STOPS[4], entry:entry(4) },
  { id:'action', label:'Review', beat:5, start:STOPS[5], entry:entry(5) },
  { id:'collective', label:'Society', beat:6, start:STOPS[6], entry:entry(6) },
].map(Object.freeze));

export function chapterAt(progress) {
  const value = Math.max(0, Math.min(1, Number(progress) || 0));
  return Math.max(0, CHAPTERS.findLastIndex(chapter => value >= chapter.start));
}
