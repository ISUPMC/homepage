import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_CYCLE_MS, floatingCardCapacity, floatingCardPage, shuffledCardOrder, spotlightCardState } from '../src/card-cycle.js';

test('twenty-note shuffles are complete, repeatable per seed and different between seeds', () => {
  const order = shuffledCardOrder(20, 'first-session');
  assert.equal(new Set(order).size, 20);
  assert.deepEqual([...order].sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i));
  assert.deepEqual(order, shuffledCardOrder(20, 'first-session'));
  assert.notDeepEqual(order, shuffledCardOrder(20, 'second-session'));
});

test('a small visible window reaches every note and replaces only one at a time', () => {
  for (const capacity of [1, 2, 3]) {
    for (let seed = 0; seed < 25; seed += 1) {
      const order = shuffledCardOrder(20, seed);
      const seen = new Set();
      let previous;
      for (let step = 0; step < 20; step += 1) {
        const visible = floatingCardPage(20, capacity, step).map((i) => order[i]);
        assert.equal(visible.length, capacity);
        assert.equal(new Set(visible).size, capacity);
        if (previous) assert.equal(visible.filter((id) => previous.includes(id)).length, capacity - 1);
        visible.forEach((id) => seen.add(id));
        previous = visible;
      }
      assert.equal(seen.size, 20);
    }
  }
});

test('empty and undersized pools never duplicate notes to fill capacity', () => {
  assert.deepEqual(shuffledCardOrder(0, 'empty'), []);
  assert.deepEqual(shuffledCardOrder(1, 'single'), [0]);
  assert.deepEqual(floatingCardPage(0, 3, 10), []);
  assert.equal(new Set(floatingCardPage(2, 3, 10)).size, 2);
});

test("scene spotlight cards reveal and retire reversibly within their local windows", () => {
  assert.deepEqual(spotlightCardState(0.1), { opacity: 0, reveal: 0 });
  assert.ok(spotlightCardState(0.5).opacity > 0.99);
  assert.deepEqual(spotlightCardState(1), { opacity: 0, reveal: 1 });
  assert.deepEqual(spotlightCardState(0.2, true), { opacity: 1, reveal: 1 });
  const machine = spotlightCardState(0.9, false, { revealStart: 0.8, revealEnd: 0.88, retireStart: 0.96, retireEnd: 0.99 });
  assert.ok(machine.opacity > 0.99);
  assert.deepEqual(spotlightCardState(0.79, false, { revealStart: 0.8, revealEnd: 0.88, retireStart: 0.96, retireEnd: 0.99 }), { opacity: 0, reveal: 0 });
  assert.equal(spotlightCardState(1, false, { revealStart: 0.8, revealEnd: 0.88, retireStart: 0.96, retireEnd: 0.99 }).opacity, 0);
  assert.deepEqual(
    spotlightCardState(0.5, true, { revealStart: 0.42, retireEnd: 0.585 }),
    { opacity: 1, reveal: 1 },
  );
  assert.deepEqual(
    spotlightCardState(0.65, true, { revealStart: 0.42, retireEnd: 0.585 }),
    { opacity: 0, reveal: 1 },
  );
});

test("floating capacity shows a few notes and circulates one step at a time", () => {
  assert.equal(CARD_CYCLE_MS, 3600);
  assert.equal(floatingCardCapacity(1440, 900), 3);
  assert.equal(floatingCardCapacity(900, 844), 2);
  assert.equal(floatingCardCapacity(768, 480), 1);
  assert.equal(floatingCardCapacity(390, 844), 2);
  assert.equal(floatingCardCapacity(320, 700), 2);
  assert.equal(floatingCardCapacity(390, 540), 2);
  assert.equal(floatingCardCapacity(390, 500), 1);
  assert.equal(floatingCardCapacity(844, 560), 1, "a phone on its side keeps one slip beside the drawing");
  assert.deepEqual(floatingCardPage(5, 3, 0), [0, 1, 2]);
  assert.deepEqual(floatingCardPage(5, 3, 1), [1, 2, 3]);
  assert.deepEqual(floatingCardPage(5, 3, 2), [2, 3, 4]);
  assert.deepEqual(floatingCardPage(5, 3, 3), [3, 4, 0]);
  assert.deepEqual(floatingCardPage(5, 3, 4), [4, 0, 1]);
  assert.deepEqual(floatingCardPage(5, 3, 5), [0, 1, 2]);
  assert.deepEqual(floatingCardPage(5, 1, 0), [0]);
  assert.deepEqual(floatingCardPage(5, 1, 4), [4]);
  assert.deepEqual(floatingCardPage(5, 1, 5), [0]);
});
