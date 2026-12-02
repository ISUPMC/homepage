import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MACHINE_FUNCTION_SECTIONS, MACHINE_LIMIT_SECTIONS, splitSections } from "../src/transcript.js";

const data = JSON.parse(readFileSync(new URL("../content/prototype-content.json", import.meta.url), "utf8"));
const machine = data.mainlineBeats.find((beat) => beat.beatKey === "machine");
const machineLimit = data.copyBlocks.find((copy) => copy.copyId === machine.explicitNonClaimCopyIds[0]).text;

test("sections split before their opening phrases and keep every character", () => {
  const sections = [["First", "Alpha"], ["Second", "beta"], ["Third", "gamma"]];
  const parts = splitSections("Alpha one, beta two, gamma three.", sections);
  assert.deepEqual(parts, [
    { title: null, text: "Alpha one," },
    { title: "Second", text: "beta two," },
    { title: "Third", text: "gamma three." },
  ]);
  const missing = splitSections("Alpha one, gamma three.", sections);
  assert.deepEqual(missing.map(({ title }) => title), [null, "Third"]);
  assert.equal(missing.map(({ text }) => text).join(" "), "Alpha one, gamma three.");
});

// Dataset prose edits must not silently fold a Machine part into its neighbour.
test("every Machine transcript heading still matches the published dataset", () => {
  for (const [text, sections] of [[machine.narrativeFunction, MACHINE_FUNCTION_SECTIONS], [machineLimit, MACHINE_LIMIT_SECTIONS]]) {
    const parts = splitSections(text, sections);
    assert.deepEqual(parts.map(({ title }) => title), [null, ...sections.slice(1).map(([title]) => title)]);
    assert.equal(parts.map(({ text: part }) => part).join(" "), text.trim());
    assert.ok(parts.every(({ text: part }) => part.length > 0));
  }
});
