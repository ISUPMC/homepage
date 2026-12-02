import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CARRIER_HANDOFF_STARTS, STOPS, machineProgress } from "../src/progress.js";
import { handoffAt } from "../src/scene-handoffs.js";
import { intentStaging } from "../src/scenes/intent.js";
import { transportStaging } from "../src/scenes/transport.js";
import { machineSectionAt } from "../src/scenes/machine/index.js";
import {
  FACILITY_LIGHT_ORDER,
  FACILITY_LIGHT_SEQUENCE,
  facilityEntrance,
  facilityLightState,
  facilityStaging,
} from "../src/scenes/machine/facility.js";
import { completeBipartiteLinks, fabricLineState, fabricStaging } from "../src/scenes/machine/fabric.js";
import { packageExplodeState, packageScreenState } from "../src/scenes/machine/package.js";
import { CARRIER_ROUTE, carrierRoutePosition, datapathStaging, logicZoomState } from "../src/scenes/machine/datapath.js";
import { executionLineState, executionViewportOffset, tilingState } from "../src/scenes/machine/execution.js";
import { encodingLaneState, encodingResolution } from "../src/scenes/encoding.js";
import { attentionGeometry, attentionScanState } from "../src/scenes/attention.js";
import { actionStaging } from "../src/scenes/action.js";
import { collectiveStaging } from "../src/scenes/collective.js";

const tiledMatmul = JSON.parse(readFileSync(new URL("../examples/tiled_matmul.json", import.meta.url), "utf8"));
const samples = (count = 1001) => Array.from({ length: count }, (_, index) => index / (count - 1));

// Each named step finishes before the next one starts, and none runs backwards.
function assertSequential(staging, keys) {
  const states = samples().map(staging);
  for (const key of keys) states.slice(1).forEach((state, index) => assert.ok(state[key] >= states[index][key], `${key} is monotonic`));
  keys.slice(1).forEach((key, index) => {
    const previous = keys[index];
    assert.ok(states.every((state) => state[key] === 0 || state[previous] === 1), `${previous} completes before ${key} starts`);
  });
  assert.ok(keys.every((key) => states.at(-1)[key] === 1));
}

test("Intent reveals its fragments before collapsing and committing the request", () => {
  const early = intentStaging(0.08, 37);
  const revealed = intentStaging(0.4, 37);
  const collapsed = intentStaging(0.7, 37);
  const committing = intentStaging(0.76, 37);
  const settled = intentStaging(0.8, 37);

  assert.ok(early.fragmentReveal[0] > 0);
  assert.equal(early.fragmentReveal[1], 0);
  assert.equal(early.fragmentReveal[2], 0);
  assert.deepEqual(revealed.fragmentReveal, [1, 1, 1]);
  assert.equal(revealed.collapse, 0);
  assert.equal(revealed.commit, 0);
  assert.equal(collapsed.collapse, 1);
  assert.equal(collapsed.commit, 0);
  assert.ok(committing.commit > 0 && committing.commit < 1);
  assert.equal(settled.commit, 1);
  assert.equal(settled.characters, 37);
});

test("Network forwards, queues, waits, dispatches and runs in order", () => {
  assertSequential(transportStaging, ["forward", "enqueue", "wait", "dispatch", "run"]);
});

test("Facility entrance advances the selected rack pair in order", () => {
  const firstPair = facilityEntrance(0.01);
  const secondPair = facilityEntrance(0.025);
  const thirdPair = facilityEntrance(0.04);
  const settled = facilityEntrance(0.06);

  assert.equal(firstPair.activePair, 0);
  assert.equal(secondPair.activePair, 1);
  assert.equal(thirdPair.activePair, 2);
  assert.ok(firstPair.rackPairs[0] > 0);
  assert.ok(secondPair.rackPairs[1] > 0);
  assert.ok(thirdPair.rackPairs[2] > 0);
  assert.deepEqual(settled.rackPairs, [1, 1, 1]);
  assert.equal(facilityStaging(0.1).focus > 0, true);
  assert.deepEqual(facilityStaging(0.2), { focus: 1, trace: 1 });
});

test("Facility holds a fixed field through paired appearances and the settled hold", () => {
  const wide = facilityEntrance(0);
  const innerPair = facilityEntrance(0.012);
  const middlePair = facilityEntrance(0.028);
  const outerPair = facilityEntrance(0.048);
  const field = facilityEntrance(0.12);
  const settled = facilityEntrance(0.19);
  assert.equal(wide.phase, "pairing");
  assert.equal(wide.opacity, 1);
  assert.equal(wide.trayOpacity, 1);
  assert.equal(wide.aisleOpacity, 1);
  assert.equal(wide.scale, 1);
  assert.equal(wide.translateY, 0);
  assert.ok(innerPair.rackPairs[0] > innerPair.rackPairs[1]);
  assert.ok(middlePair.rackPairs[1] > middlePair.rackPairs[2]);
  assert.ok(outerPair.rackPairs[2] > 0.8);
  assert.deepEqual(facilityEntrance(0.055).rackPairs, [1, 1, 1]);
  assert.equal(field.phase, "field");
  assert.equal(field.scale, 1);
  assert.equal(field.translateY, 0);
  assert.equal(field.contextOpacity, 1);
  assert.equal(settled.phase, "settled");
  assert.equal(settled.scale, 1);
  assert.equal(settled.translateY, 0);
  assert.deepEqual(facilityEntrance(0.11), facilityEntrance(0.11));
  assert.deepEqual(facilityEntrance(0.1, true), {
    phase: "settled",
    opacity: 1,
    scale: 1,
    translateY: 0,
    contextOpacity: 1,
    trayOpacity: 1,
    aisleOpacity: 1,
    rackPairs: [1, 1, 1],
    activePair: 2,
  });
});

test("Facility server indicators are larger, longer, and run exactly 50 seeded events after every rack", () => {
  assert.deepEqual([...FACILITY_LIGHT_ORDER].sort((a, b) => a - b), Array.from({ length: 15 }, (_, index) => index));
  assert.equal(FACILITY_LIGHT_SEQUENCE.length, 50);
  [0, 15, 30].forEach((start) => {
    assert.deepEqual([...FACILITY_LIGHT_SEQUENCE.slice(start, start + 15)].sort((a, b) => a - b), Array.from({ length: 15 }, (_, index) => index));
  });
  assert.equal(new Set(FACILITY_LIGHT_SEQUENCE.slice(45)).size, 5);
  assert.ok(FACILITY_LIGHT_SEQUENCE.slice(1).every((channel, index) => channel !== FACILITY_LIGHT_SEQUENCE[index]));
  const channels = Array.from({ length: 15 }, (_, channel) => ({ pair: Math.floor(channel / 5), row: channel % 5 }));
  assert.ok(channels.every(({ pair, row }) => !facilityLightState(0.0579, pair, row).active));
  const denseOverlap = channels
    .filter(({ pair, row }) => facilityLightState(0.0622, pair, row).active)
    .map(({ pair, row }) => pair * 5 + row);
  assert.deepEqual(denseOverlap.sort((a, b) => a - b), [FACILITY_LIGHT_SEQUENCE[0], FACILITY_LIGHT_SEQUENCE[1]].sort((a, b) => a - b));
  const firstChannel = FACILITY_LIGHT_SEQUENCE[0];
  assert.equal(facilityLightState(0.0673, Math.floor(firstChannel / 5), firstChannel % 5).active, true);
  const sustainedOverlap = channels.filter(({ pair, row }) => facilityLightState(0.0746, pair, row).active);
  assert.ok(sustainedOverlap.length >= 4);
  assert.ok(channels.every(({ pair, row }) => !facilityLightState(0.1798, pair, row).active));
  FACILITY_LIGHT_SEQUENCE.forEach((channel, rank) => {
    const state = facilityLightState(0.058 + rank * 0.00228 + 0.0052, Math.floor(channel / 5), channel % 5);
    assert.ok(state.flash > 0.99);
  });
  channels.forEach(({ pair, row }) => {
    const peak = Math.max(...Array.from({ length: 181 }, (_, index) => facilityLightState(index / 1000, pair, row).flash));
    assert.ok(peak > 0.9);
    assert.deepEqual(facilityLightState(0.1, pair, row), facilityLightState(0.1, pair, row));
    const staticState = facilityLightState(0.1, pair, row, true);
    assert.equal(staticState.channel, pair * 5 + row);
    assert.equal(staticState.base, 0.24 + (((pair * 5 + row) * 7) % 5) * 0.02);
    assert.equal(staticState.flash, 0);
    assert.equal(staticState.active, false);
  });
});

test("Fabric resolves the AllReduce ring before exposing its result", () => {
  const samples = Array.from({ length: 111 }, (_, index) => fabricStaging(0.18 + index * 0.002));
  assert.ok(samples.every(({ ring, result }) => ring + 1e-12 >= result));
  const beforeResult = fabricStaging(0.34);
  const resolving = fabricStaging(0.36);
  const settled = fabricStaging(0.38);
  assert.ok(beforeResult.ring > 0 && beforeResult.result === 0);
  assert.equal(resolving.ring, 1);
  assert.ok(resolving.result > 0);
  assert.deepEqual(settled, { reveal: 1, corridor: 0, collective: 1, ring: 1, result: 1 });
});

test("HGX H100 reference preserves eight GPU to four NVSwitch connectivity", () => {
  const links = completeBipartiteLinks(8, 4);
  assert.equal(links.length, 32);
  assert.equal(new Set(links.map(({ left }) => left)).size, 8);
  assert.equal(new Set(links.map(({ right }) => right)).size, 4);
  assert.equal(new Set(links.map(({ left, right }) => `${left}:${right}`)).size, 32);
});

test("NVLink base lines resolve in black before deterministic seeded flashes", () => {
  const order = [3, 27, 7, 15, 21, 13, 17, 31, 16, 19, 1, 4, 18, 30, 25, 28, 9, 8, 23, 11, 22, 24, 5, 26, 12, 10, 20, 0, 2, 14, 29, 6];
  const rank = new Map(order.map((lineIndex, index) => [lineIndex, index]));
  const at = (phase) => Array.from({ length: 32 }, (_, lineIndex) => fabricLineState(phase, lineIndex, rank.get(lineIndex)));
  const forward = Array.from({ length: 41 }, (_, index) => at(index / 40));
  const reverse = Array.from({ length: 41 }, (_, index) => at((40 - index) / 40)).reverse();
  assert.deepEqual(forward, reverse);
  assert.ok(at(0.34).every((state) => state.active && state.flash === 0));
  assert.ok(forward.some((lines) => lines.filter((state) => state.flash > 0.06).length >= 2));
  assert.deepEqual(fabricLineState(0.5, 1, 2, true), { base: 1, flash: 0, active: true });
});

test("the GPU package rises off the board, then its dies lift, without moving sideways", () => {
  const flat = packageExplodeState(0.42);
  const risen = packageExplodeState(0.47);
  const lifted = packageExplodeState(0.545);
  assert.deepEqual(flat.assembly, { y: 60, scale: 0.92 });
  assert.equal(flat.lift, 0);
  assert.deepEqual(risen.assembly, { y: 0, scale: 1 });
  assert.equal(risen.lift, 0);
  assert.deepEqual(risen.shell, { tiltX: 54, roll: -4, depth: 1 });
  assert.deepEqual({ iodZ: lifted.iodZ, xcdZ: lifted.xcdZ, hbmZ: lifted.hbmZ }, { iodZ: 8, xcdZ: 38, hbmZ: 18 });
  assert.ok(lifted.xcdZ > lifted.hbmZ && lifted.hbmZ > lifted.iodZ, "compute dies lift furthest off their I/O dies");
  assert.deepEqual(packageExplodeState(0.1, true), lifted);
});

test("logical zoom moves through the tiled GEMM datapath stages to guarded store", () => {
  // Five even stages between the opened compute surface (.605) and the handoff (.73).
  const samples = [0.61, 0.64, 0.665, 0.69, 0.72].map((local) => logicZoomState(local));
  assert.deepEqual(samples.map((state) => state.currentStage), ["index", "load", "barrier", "compute", "store"]);
  assert.ok(samples[0].core < samples.at(-1).core);
  assert.deepEqual(logicZoomState(0.69), logicZoomState(0.69));
  assert.equal(logicZoomState(0.56, true).currentStage, "store");
});

test("the datapath draws its bounds-check wire during the load-to-sync stretch, before the store", () => {
  assert.equal(datapathStaging(0.6, 0.3).gate, 0);
  assert.ok(datapathStaging(0.68, 0.5).gate > 0 && datapathStaging(0.68, 0.5).gate < 1);
  assert.deepEqual(datapathStaging(0.72, 0.8), { gate: 1 });
});

test("the datapath carrier stands on the highlighted stage's blocks", () => {
  assert.deepEqual(CARRIER_ROUTE, ["address", "global", "shared", "barrier", "mac", "acc", "bounds", "output"]);
  const stageBlocks = { index: [0], load: [1, 2], barrier: [3], compute: [4, 5], store: [6, 7] };
  for (let i = 0; i <= 500; i += 1) {
    const progress = i / 500;
    const stage = ["index", "load", "barrier", "compute", "store"][Math.min(4, Math.floor(progress * 5))];
    const within = progress * 5 - Math.floor(progress * 5);
    const position = carrierRoutePosition(progress);
    // After its move in the first part of each stage, the carrier is on that stage's blocks.
    if (within > 0.46 || progress === 1) {
      const [first, last] = [stageBlocks[stage][0], stageBlocks[stage].at(-1)];
      assert.ok(position >= first - 1e-9 && position <= last + 1e-9, `${stage} at ${progress}: ${position}`);
    }
  }
  const positions = Array.from({ length: 501 }, (_, i) => carrierRoutePosition(i / 500));
  positions.slice(1).forEach((value, i) => assert.ok(value >= positions[i] - 1e-12, "the carrier never goes back along the route"));
  assert.equal(carrierRoutePosition(0), 0);
  assert.equal(carrierRoutePosition(1), 7);
});

test("weighted tiled GEMM execution follows metadata source order and activates phases after their last line", () => {
  const phaseCount = Math.max(...tiledMatmul.lines.map(({ phase }) => phase)) + 1;
  const counts = Array.from({ length: phaseCount }, (_, phase) => tiledMatmul.lines.filter((line) => line.phase === phase).length);
  const weights = tiledMatmul.lines.map(({ weight = 1 }) => weight);
  assert.deepEqual(counts, [18, 8, 2, 6, 5]);
  const first = executionLineState(0, counts, 2, false, weights);
  const atStep = (step) => executionLineState((step + 0.1) / first.totalSteps, counts, 2, false, weights);
  const states = Array.from({ length: first.totalSteps }, (_, step) => atStep(step));
  const visits = states.filter((state) => state.currentLine >= 0).map((state) => state.currentLine);
  assert.deepEqual([...new Set(visits)], Array.from({ length: weights.length }, (_, line) => line));
  assert.deepEqual(visits.reduce((seen, line) => {
    seen[line] = (seen[line] || 0) + 1;
    return seen;
  }, {}), Object.fromEntries(weights.map((weight, line) => [line, weight])));
  assert.equal(first.step, 0);
  assert.equal(first.totalSteps, weights.reduce((total, weight) => total + weight, 0) + counts.length * 2);
  assert.equal(first.currentLine, 0);
  assert.equal(first.completedLine, -1);
  assert.equal(first.currentPhase, 0);
  assert.equal(first.activatedPhase, -1);
  assert.equal(first.completedPhase, -1);
  assert.equal(first.phaseProgress, 0);

  let phaseStart = 0;
  counts.forEach((count, phase) => {
    const lastLine = phaseStart + count - 1;
    const lastLineState = states.findLast((state) => state.currentLine === lastLine);
    const activation = states.find((state) => state.activatedPhase === phase);
    assert.ok(lastLineState, `phase ${phase} must show its final source line`);
    assert.ok(activation, `phase ${phase} must have a completion hold`);
    assert.equal(lastLineState.activatedPhase, -1);
    assert.equal(activation.completedLine, lastLine);
    assert.ok(activation.step > lastLineState.step);
    phaseStart += count;
  });
  assert.deepEqual(executionLineState(0.2, counts, 2, true, weights), {
    step: first.totalSteps - 1,
    totalSteps: first.totalSteps,
    currentLine: -1,
    completedLine: weights.length - 1,
    currentPhase: counts.length - 1,
    activatedPhase: counts.length - 1,
    completedPhase: counts.length - 1,
    phaseProgress: 1,
  });
});

test("the tiling drawing follows the kernel: map, loop along K, then store", () => {
  const counts = [18, 8, 2, 6, 5];
  const weights = tiledMatmul.lines.map(({ weight = 1 }) => weight);
  const states = samples().map((progress) => tilingState(executionLineState(progress, counts, 2, false, weights)));
  const ks = states.map(({ k }) => k).filter((k) => k >= 0);
  ks.slice(1).forEach((k, index) => assert.ok(k >= ks[index], "k only moves forward"));
  assert.ok(new Set(ks).size > 1);
  assert.ok(states.every((state) => !state.stored || state.accumulated === 1), "C is stored only after the last k step");
  // Each part runs in its own phase: map, load, sync, then the K glide as C accumulates.
  states.forEach((state) => {
    if (state.load > 0) assert.equal(state.map, 1);
    if (state.sync > 0) assert.equal(state.load, 1);
    if (state.accumulated > 0) assert.equal(state.sync, 1);
    if (state.store > 0) assert.equal(state.accumulated, 1);
    assert.ok(state.along >= 0 && state.along <= 3);
  });
  const alongs = states.map(({ along }) => along);
  alongs.slice(1).forEach((along, index) => assert.ok(along >= alongs[index] - 1e-12, "the tiles only move forward along K"));
  assert.deepEqual(tilingState({}, true), { mapped: true, map: 1, load: 1, sync: 1, along: 3, k: -1, accumulated: 1, store: 1, stored: true });
});

test("CUDA source viewport centers the active line and clamps at both ends at every size", () => {
  assert.equal(executionViewportOffset(0, 12, 120, 300), 0);
  assert.equal(executionViewportOffset(144, 12, 120, 300), 90);
  assert.equal(executionViewportOffset(294, 12, 120, 300), 180);
  assert.equal(executionViewportOffset(0, 18, 360, 900), 0);
  assert.equal(executionViewportOffset(180, 18, 360, 900), 9);
  assert.equal(executionViewportOffset(880, 18, 360, 900), 540);
  const forward = Array.from({ length: 25 }, (_, line) => executionViewportOffset(line * 12, 12, 120, 300));
  const reverse = Array.from({ length: 25 }, (_, line) => executionViewportOffset((24 - line) * 12, 12, 120, 300)).reverse();
  assert.deepEqual(forward, reverse);
});

test("each Encoding piece in turn travels through W and fills its column before the resolution", () => {
  const local = Array.from({ length: 1001 }, (_, i) => i / 1000);
  const starts = [];
  for (let lane = 0; lane < 6; lane += 1) {
    const states = local.map((value) => encodingLaneState(value, lane));
    assert.deepEqual(states[0], { source: 0, travel: 0, pulse: false, fill: 0 });
    // The piece lights, its lane carries it down, then its column fills.
    const firstTravel = states.findIndex((state) => state.travel > 0);
    const firstFill = states.findIndex((state) => state.fill > 0);
    const full = states.findIndex((state) => state.fill > 1 - 1e-9);
    assert.ok(firstTravel > 0 && firstFill > firstTravel && full > firstFill);
    assert.ok(states[firstFill].travel > .9, "the column fills once the piece has arrived");
    states.slice(1).forEach((state, i) => {
      assert.ok(state.travel >= states[i].travel && state.fill >= states[i].fill, "scrolling forward never undoes a lane");
    });
    assert.ok(local[full] <= .72, "every column is full before the resolution completes");
    starts.push(firstTravel);
  }
  starts.slice(1).forEach((start, i) => assert.ok(start > starts[i], "lanes run in order, 01 to 06"));
  assert.deepEqual(encodingLaneState(0.3, 2, true), { source: 0, travel: 1, pulse: false, fill: 1 });
});

test("Encoding reaches its resolved vector before the Attention handoff", () => {
  const encodingEnd = encodingResolution(0.8);
  const handoffStart = CARRIER_HANDOFF_STARTS[3];
  assert.equal(encodingEnd, 1);
  assert.ok(handoffStart > 0.8);
  assert.equal(encodingResolution(handoffStart), 1);
  assert.equal(encodingResolution(0.7), 0);
});

test("Attention scan gives Q and carrier one shared progression", () => {
  const start = attentionScanState(0.08);
  const middle = attentionScanState(0.45);
  const end = attentionScanState(0.82);
  assert.deepEqual(start, { progress: 0, column: 0, active: 0, revealed: 0 });
  assert.ok(Math.abs(middle.column - 2.5) < 1e-12);
  assert.equal(middle.active, 3);
  assert.deepEqual(end, { progress: 1, column: 5, active: 5, revealed: 5 });
  assert.deepEqual(attentionScanState(0, 6, true), end);
});

test("attention scores, V and Z share the six ordered position rows inside the plate", () => {
  for (const tall of [false, true]) {
    const g = attentionGeometry(tall);
    assert.equal(g.rows.length, 6);
    assert.ok(g.rows.every((y, index) => index === 0 || y > g.rows[index - 1]));
    // Left to right: scores, ×, V, =, Z, all inside the drawing.
    assert.ok(g.gridLeft < g.gridRight && g.gridRight < g.times && g.times < g.vLeft);
    assert.ok(g.vRight < g.equals && g.equals < g.zLeft && g.zRight <= g.box[0]);
    assert.ok(g.top > 0 && g.bottom <= g.box[1]);
  }
});

test("Action approaches and then stops at the responsibility boundary", () => {
  const approaching = actionStaging(0.6);
  const boundary = actionStaging(0.64);
  const afterBoundary = actionStaging(1);

  assert.ok(approaching.approach < 1);
  assert.ok(approaching.boundary < 1);
  assert.deepEqual(boundary, { approach: 1, boundary: 1 });
  assert.deepEqual(afterBoundary, boundary);
  assert.deepEqual(Object.keys(afterBoundary), ["approach", "boundary"]);
});

test("reduced motion shows every scene settled", () => {
  assert.deepEqual(intentStaging(0.12, 45, true), { characters: 45, focus: 2, collapse: 1, commit: 1, fragmentReveal: [1, 1, 1] });
  assert.deepEqual(actionStaging(0.12, true), { approach: 1, boundary: 1 });
  assert.deepEqual(transportStaging(0.12, true), { forward: 1, enqueue: 1, wait: 1, dispatch: 1, run: 1 });
  assert.deepEqual(facilityStaging(0.12, true), { focus: 1, trace: 1 });
  assert.deepEqual(fabricStaging(0.12, true), { reveal: 1, corridor: 0, collective: 1, ring: 1, result: 1 });
  assert.deepEqual(datapathStaging(0.12, 0, true), { gate: 1 });
  assert.equal(encodingResolution(0.12, true), 1);
  assert.deepEqual(collectiveStaging(0.12, true), { arrival: 1, terminal: 1 });
});

test("Machine sections follow the declared cuts in both directions", () => {
  const samples = Array.from({ length: 1001 }, (_, index) => index / 1000);
  const sections = samples.map(machineSectionAt);
  assert.deepEqual([...new Set(sections)], [0, 1, 2, 3, 4]);
  assert.deepEqual([0, 0.1799, 0.18, 0.4, 0.58, 0.78, 1].map(machineSectionAt), [0, 0, 1, 2, 3, 4, 4]);
  assert.deepEqual([...samples].reverse().map(machineSectionAt).reverse(), sections);
});

test("the GPU surface takeover is confined to its window and ends before the Machine handoff", () => {
  const active = samples(2001).filter((local) => packageScreenState(local).active);
  assert.ok(Math.min(...active) >= 0.525 && Math.max(...active) < 0.64);
  assert.equal(packageScreenState(0.58, true).active, false);
  assert.ok(0.64 < CARRIER_HANDOFF_STARTS[2]);
});

test("late carriers advance with scroll, monotonically, and settle under reduced motion", () => {
  const progressions = [
    (local, reduced) => attentionScanState(local, 6, reduced).progress,
    (local, reduced) => actionStaging(local, reduced).approach,
    (local, reduced) => collectiveStaging(local, reduced).terminal,
  ];
  for (const progression of progressions) {
    const values = Array.from({ length: 101 }, (_, index) => progression(index / 100, false));
    values.slice(1).forEach((value, index) => assert.ok(value >= values[index]));
    assert.equal(values[0], 0);
    assert.equal(values.at(-1), 1);
    assert.equal(progression(0.24, true), 1);
  }
});

test("matched-outline handoffs run only between the original drawings they fit, and never under reduced motion", () => {
  const names = new Set();
  for (let index = 0; index <= 42000; index += 1) {
    const progress = index / 42000;
    const handoff = handoffAt(progress);
    if (handoff) {
      names.add(handoff.name);
      assert.ok(handoff.t > 0 && handoff.t < 1);
    }
    assert.equal(handoffAt(progress, true), null);
  }
  assert.deepEqual([...names], ["rack-fabric", "code-encoding", "responsibility-people"]);
  // The GPU surface takeover never overlaps one.
  for (let local = 0.525; local < 0.64; local += 0.001) assert.equal(handoffAt(machineProgress(local)), null);
  assert.equal(handoffAt(STOPS[1]), null, "Question hands over to Network through the carrier alone");
});
