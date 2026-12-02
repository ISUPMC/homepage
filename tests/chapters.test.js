import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, chapterAt } from '../src/chapters.js';
import { STOPS, BEAT_DURATIONS_MS, PLAYBACK_DURATION_MS, beatState, scrollTopForProgress, progressFromScroll } from '../src/progress.js';

test('nine navigation chapters preserve the seven semantic stages and original duration', () => {
  assert.deepEqual(CHAPTERS.map(x => x.id), ['intent','transport','infrastructure','architecture','kernels','encoding','attention','action','collective']);
  assert.deepEqual(CHAPTERS.map(x => x.beat), [0,1,2,2,2,3,4,5,6]);
  assert.equal(STOPS.length, 8);
  assert.equal(PLAYBACK_DURATION_MS, 42000);
  assert.equal(BEAT_DURATIONS_MS[2], 18000);
});

test('chapter entry points are readable and resolve to their declared semantic stage', () => {
  CHAPTERS.forEach((chapter,index) => {
    const end=CHAPTERS[index+1]?.start ?? 1;
    assert.ok(chapter.entry>=chapter.start && chapter.entry<end);
    assert.equal(chapterAt(chapter.entry), index);
    assert.equal(beatState(chapter.entry).index, chapter.beat);
    const y=scrollTopForProgress(chapter.entry,0,40000,900);
    assert.ok(Math.abs(progressFromScroll(y,0,40000,900)-chapter.entry)<1e-10);
  });
});

test('Machine chapter boundaries retain its actual animation phase boundaries', () => {
  const span=STOPS[3]-STOPS[2];
  assert.equal(CHAPTERS[3].start, STOPS[2]+span*.4);
  assert.equal(CHAPTERS[4].start, STOPS[2]+span*.78);
  assert.equal(CHAPTERS[5].start, STOPS[3]);
  assert.ok(Math.abs((CHAPTERS[3].start-CHAPTERS[2].start)*42000-7200)<1e-9);
  assert.ok(Math.abs((CHAPTERS[4].start-CHAPTERS[3].start)*42000-6840)<1e-9);
  assert.ok(Math.abs((CHAPTERS[5].start-CHAPTERS[4].start)*42000-3960)<1e-9);
});

test('chapter lookup is bounded, ordered and identical in reverse', () => {
  const samples=Array.from({length:1001},(_,i)=>i/1000);
  const forward=samples.map(chapterAt);
  assert.deepEqual([...samples].reverse().map(chapterAt).reverse(),forward);
  assert.ok(forward.every((x,i)=>i===0 || x>=forward[i-1]));
  assert.equal(chapterAt(-1),0);assert.equal(chapterAt(2),8);assert.equal(chapterAt(NaN),0);
});
