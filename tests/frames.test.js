import test from "node:test";
import assert from "node:assert/strict";
import { clamp, phase, smoothstep } from "../src/math.js";
import { arriveFrame, contractFrame, frameAlongPath, frameFromPixels, travelFrame, viewportLineGeometry } from "../src/frames.js";

test("clamp and smoothstep preserve endpoints", () => {
  assert.equal(clamp(-1), 0);
  assert.equal(clamp(2), 1);
  assert.equal(smoothstep(0), 0);
  assert.equal(smoothstep(1), 1);
});

test("viewport line geometry preserves both authored endpoints", () => {
  const horizontal = viewportLineGeometry({ x1: 17, y1: 57, x2: 83, y2: 57 }, 1440, 900);
  assert.equal(horizontal.left, 244.8);
  assert.equal(horizontal.top, 513);
  assert.ok(Math.abs(horizontal.length - 950.4) < 1e-9);
  assert.ok(Math.abs(horizontal.x2 - 1195.2) < 1e-9);
  assert.equal(horizontal.y2, 513);

  const vertical = viewportLineGeometry({ x1: 72, y1: 21, x2: 72, y2: 76 }, 390, 844);
  assert.ok(Math.abs(vertical.left - 280.8) < 1e-9);
  assert.ok(Math.abs(vertical.top - 177.24) < 1e-9);
  assert.ok(Math.abs(vertical.length - 464.2) < 1e-9);
  assert.ok(Math.abs(vertical.x2 - 280.8) < 1e-9);
  assert.ok(Math.abs(vertical.y2 - 641.44) < 1e-9);
});

test("carrier path interpolation reconstructs identically in reverse", () => {
  const path = [
    { x1: 10, y1: 80, x2: 90, y2: 80 },
    { x1: 10, y1: 30, x2: 90, y2: 30 },
    { x1: 10, y1: 55, x2: 90, y2: 55 },
    { x1: 10, y1: 44, x2: 96, y2: 44 },
  ];
  const progress = Array.from({ length: 101 }, (_, index) => index / 100);
  const forward = progress.map((value) => frameAlongPath(path, value));
  const reverse = [...progress].reverse().map((value) => frameAlongPath(path, value)).reverse();
  assert.deepEqual(forward, reverse);
  assert.deepEqual(forward[0], path[0]);
  assert.deepEqual(forward.at(-1), path.at(-1));
});

test("phase eases through its window and holds outside it", () => {
  assert.equal(phase(1, 2, 4), 0);
  assert.equal(phase(3, 2, 4), 0.5);
  assert.equal(phase(5, 2, 4), 1);
});

test("pixel frames are stage percentages", () => {
  const stage = { left: 100, top: 50, width: 800, height: 400 };
  assert.deepEqual(frameFromPixels(100, 50, 900, 450, stage), { x1: 0, y1: 0, x2: 100, y2: 100 });
  assert.deepEqual(frameFromPixels(500, 250, 500, 250, stage), { x1: 50, y1: 50, x2: 50, y2: 50 });
});

test("between scenes the line draws into its head, travels, then extends into its new frame", () => {
  const current = { x1: 10, y1: 10, x2: 20, y2: 10 };
  const next = { x1: 50, y1: 20, x2: 50, y2: 80 };
  assert.deepEqual(contractFrame(current, 0), current);
  assert.deepEqual(contractFrame(current, 1), { x1: 20, y1: 10, x2: 20, y2: 10 }, "drawn into its head");
  assert.deepEqual(travelFrame(current, next, 0), { x1: 20, y1: 10, x2: 20, y2: 10 });
  assert.deepEqual(travelFrame(current, next, 1), { x1: 50, y1: 20, x2: 50, y2: 20 }, "a point where the next frame starts");
  assert.deepEqual(arriveFrame(next, 0), { x1: 50, y1: 20, x2: 50, y2: 20 });
  assert.deepEqual(arriveFrame(next, 1), next);
  // Scrolling back retraces the same frames.
  const forward = Array.from({ length: 21 }, (_, i) => travelFrame(current, next, i / 20));
  const reverse = Array.from({ length: 21 }, (_, i) => travelFrame(current, next, (20 - i) / 20)).reverse();
  assert.deepEqual(forward, reverse);
});

test("an arriving line never holds back a line its scene is already growing", () => {
  const growing = { x1: 0, y1: 50, x2: 10, y2: 50 };
  // Reaching 40 by the end, the extension already covers a 10-long line midway.
  assert.deepEqual(arriveFrame(growing, 0.5, 40), growing);
  assert.ok(arriveFrame(growing, 0.1, 40).x2 < 10);
  assert.deepEqual(arriveFrame(growing, 1, 10), growing);
});
