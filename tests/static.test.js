import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");

// Every browser module, so invariants cannot be dodged by moving code between files.
async function runtimeSources() {
  const files = (await readdir(new URL("src/", root), { recursive: true })).filter((name) => name.endsWith(".js"));
  return (await Promise.all(files.sort().map((name) => read(`src/${name}`)))).join("\n");
}

function htmlText(markup) {
  return markup
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'");
}

function executionLinesFromHtml(html) {
  return [...html.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>/g)]
    .map(([, attributes, markup]) => {
      const attribute = (name) => attributes.match(new RegExp(`(?:^|\\s)${name}="([^"]+)"`))?.[1];
      const op = attribute("data-op");
      if (op === undefined) return null;
      return {
        op: Number(op),
        stage: Number(attribute("data-stages")),
        weight: Number(attribute("data-duration-weight")),
        markup,
        text: htmlText(markup),
      };
    })
    .filter(Boolean);
}

function phaseCounts(lines, field) {
  const phaseCount = Math.max(...lines.map((line) => line[field])) + 1;
  return Array.from({ length: phaseCount }, (_, phase) => lines.filter((line) => line[field] === phase).length);
}

test("page exposes seven semantic stages and nine named navigation chapters", async () => {
  const html = await read("index.html");
  assert.equal((html.match(/data-scene=/g) || []).length, 7);
  const { CHAPTERS } = await import(new URL("../src/chapters.js", import.meta.url));
  assert.equal((html.match(/data-progress=/g) || []).length, CHAPTERS.length);
  assert.deepEqual([...html.matchAll(/data-chapter="([^"]+)"/g)].map(match => match[1]), CHAPTERS.map(chapter => chapter.id));
  const navigationTargets = [...html.matchAll(/data-progress="([^"]+)"/g)].map(match => Number(match[1]));
  assert.ok(navigationTargets.every((target, index) => Math.abs(target - CHAPTERS[index].start) < 1e-9));
  assert.match(html, /<main id="top">/);
  assert.match(html, /class="intent-field"[\s\S]*class="intent-fragments"/);
  assert.match(html, /<svg class="attention-plate" role="presentation"[^>]*><\/svg>/);
  assert.doesNotMatch(html, /class="qkv"/);
  assert.match(html, /id="transcript"/);
  assert.doesNotMatch(html, /playback-toggle|playback-label|Play cinematic journey/);
  assert.match(html, /id="motion-control"[^>]*aria-pressed="true"[^>]*aria-label="Automatic scrolling/);
  assert.match(html, /aria-live="polite"><\/span>/);
  assert.match(html, /<html lang="ko">/);
});

test("idle autoplay advances native scroll without blocking manual input", async () => {
  const playback = await read("src/playback.js");
  const runtime = await runtimeSources();
  assert.match(playback, /addEventListener\("scroll", handleScroll, \{ passive: true \}\)/);
  assert.match(playback, /addEventListener\("wheel", pauseForDiscreteInput, \{ passive: true \}\)/);
  assert.match(playback, /addEventListener\("pointerdown", beginPointerInteraction, \{ passive: true \}\)/);
  assert.match(playback, /addEventListener\("pointerup", endPointerInteraction, \{ passive: true \}\)/);
  assert.match(playback, /document\.addEventListener\("focusin"/);
  assert.match(playback, /document\.querySelectorAll\("details"\)/);
  assert.match(playback, /window\.addEventListener\("hashchange"/);
  assert.match(playback, /window\.addEventListener\("pagehide", suspendForViewLifecycle\)/);
  assert.match(playback, /window\.addEventListener\("pageshow", resumeFromViewLifecycle\)/);
  assert.match(playback, /window\.addEventListener\("blur", suspendForViewLifecycle\)/);
  assert.match(playback, /window\.addEventListener\("focus", resumeFromViewLifecycle\)/);
  assert.match(playback, /function suspendForViewLifecycle\(\) \{\n    pointerActive = false;/);
  assert.match(playback, /function resumeFromViewLifecycle\(\) \{\n    pointerActive = false;/);
  assert.match(playback, /function schedulePlaybackResume\(delayMs = PLAYBACK_IDLE_RESUME_MS\)/);
  assert.match(playback, /window\.setTimeout\(beginPlayback, delayMs\)/);
  assert.match(playback, /schedulePlaybackResume\(PLAYBACK_INITIAL_DELAY_MS\)/);
  assert.match(playback, /shouldAutoplay\(autoplayContext\(progress\)\)/);
  assert.match(playback, /userPaused: autoplayUserPaused/);
  assert.match(playback, /setUserPaused\(!autoplayUserPaused\)/);
  // A frame callback's timestamp must never become the idle-resume delay.
  assert.doesNotMatch(runtime, /requestAnimationFrame\(schedulePlaybackResume\)/);
  assert.match(await read("src/main.js"), /if \(playback\.announcesChanges\(\)\) beatLive\.textContent = CHAPTERS\[currentChapter\]\.label/);
  assert.match(playback, /announceManualBeatChanges = false;\n    const progress = currentProgress\(\)/);
  assert.match(playback, /playbackComplete = isPlaybackComplete\(progressAtFrame\)/);
  assert.match(playback, /window\.scrollTo/);
  assert.doesNotMatch(runtime, /preventDefault\(|setInterval\(|requestPointerLock|playbackToggle|playbackLabel/);
  assert.doesNotMatch(runtime, /geometry\.length\}vmin/);
});

test("visual language contains no gradients or generic rounded cards", async () => {
  const css = await read("src/styles.css");
  assert.doesNotMatch(css, /gradient\(/i);
  assert.doesNotMatch(css, /border-radius\s*:/i);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /\.motion-control\[data-paused="true"\]/);
  assert.match(css, /@media \(max-width: 620px\)/);
  assert.match(css, /@media \(forced-colors: active\)/);
});

test("floating notes cite the dataset's own sources, and nothing is presented as member work", async () => {
  const html = await read("index.html");
  const css = await read("src/styles.css");
  const notes = await read("src/notes.js");
  const data = JSON.parse(await read("content/prototype-content.json"));
  const { RESEARCH_AREAS } = await import(new URL("../src/research-areas.js", import.meta.url));
  const { sourceCards, sourceTitle } = await import(new URL("../src/sources.js", import.meta.url));
  assert.deepEqual(RESEARCH_AREAS, [
    "Networks & Distributed Computing",
    "Systems & Kernel Software",
    "Architecture & Accelerated Computing",
    "Machine Learning & LLM Theory",
    "AI Systems & Inference",
    "Evaluation, Harnesses & Benchmarks",
  ]);
  const pools = sourceCards(data);
  const sources = new Map(data.sources.map((source) => [source.sourceId, source]));
  assert.deepEqual(pools.map(({ scene }) => scene), data.mainlineBeats.map(({ beatKey }) => beatKey));
  pools.forEach((pool, index) => {
    const beat = data.mainlineBeats[index];
    assert.ok(pool.cards.length >= 1, `${pool.scene} has at least one source note`);
    for (const card of pool.cards) {
      // A note is a real source record of its own beat, shown by publisher and title.
      assert.ok(beat.sourceRecordIds.includes(card.id));
      const source = sources.get(card.id);
      assert.equal(card.publisher, source.publisherOrOwner);
      assert.equal(card.title, sourceTitle(source));
      assert.ok(card.title.trim().length > 0);
      assert.ok(card.revealStart < card.revealEnd && card.revealEnd < card.retireStart && card.retireStart < card.retireEnd);
    }
  });
  assert.ok(pools.every(({ cards }) => cards.every(({ id }) => id !== "source:scenario-v2")), "internal design notes are not reader sources");
  // Within Machine, each note appears only during the section it supports.
  const machine = pools.find(({ scene }) => scene === "machine").cards;
  assert.ok(machine.find(({ id }) => id === "source:doe-datacenter-thermal").retireEnd <= 0.18);
  assert.ok(machine.find(({ id }) => id === "source:nvidia-cuda-tiled-matmul").revealStart >= 0.78);
  assert.doesNotMatch(notes, /Prototype|LAYOUT_STATUS|imageSrc/);
  assert.match(notes, /spotlightCardState\(local, discrete, card\)/);
  assert.match(notes, /element\.dataset\.floatLayout === layoutKey/);
  // Each scene still names its research area; Machine follows its sections.
  const { SCENE_AREAS } = await import(new URL("../src/research-areas.js", import.meta.url));
  assert.deepEqual(Object.keys(SCENE_AREAS), data.mainlineBeats.map(({ beatKey }) => beatKey));
  assert.deepEqual(SCENE_AREAS.machine.timeline.map(([start]) => start), [0, 0.18, 0.4, 0.58, 0.78]);
  assert.equal((html.match(/data-research-areas/g) || []).length, 2);
  assert.doesNotMatch(html, /assets\/placeholders/);
  assert.match(css, /\.spotlight-card\s*\{[^}]*position: absolute;[^}]*border: 1px solid var\(--hair\)/s);
  assert.match(css, /\.scene-areas\s*\{/);
  assert.match(css, /@keyframes spotlight-float/);
  assert.equal(data.members.length, 0);
  assert.equal(data.projects.length, 0);
  assert.equal(data.cardInsertionSlots.length, 0);
  assert.equal(data.overlayCardAssignments.length, 0);
});

test("dark mode follows the system, supports a persisted override, and remains CSP-safe", async () => {
  const html = await read("index.html");
  const css = await read("src/styles.css");
  const main = await read("src/main.js");
  const playback = await read("src/playback.js");
  const theme = await read("src/theme.js");
  assert.match(html, /<script src="\.\/src\/theme\.js"><\/script>[\s\S]*<link rel="stylesheet"/);
  assert.match(html, /id="theme-toggle"/);
  assert.doesNotMatch(css, /\.theme-toggle\[aria-pressed/);
  assert.match(html, /script-src 'self'/);
  assert.doesNotMatch(html, /unsafe-inline|sha256-/);
  assert.match(css, /@media \(prefers-color-scheme: dark\)[\s\S]*:root:not\(\[data-theme="light"\]\)/);
  assert.match(css, /:root\[data-theme="dark"\][\s\S]*--paper: #141512;[\s\S]*--ink: #eceae4/);
  assert.match(theme, /localStorage\.getItem\("theme"\)/);
  assert.match(main, /async function boot\(\) \{\s*setupThemeToggle\(\);[\s\S]*await loadPrototypeContent\(\)/);
  assert.match(await read("src/theme-toggle.js"), /localStorage\.setItem\("theme", next\)/);
  assert.match(playback, /function syncMotionControl\(\)[\s\S]*if \(reducedMotion\.matches\)[\s\S]*motionControl\.disabled = true/);
});

test("system-dark and explicit-dark token blocks stay in exact parity", async () => {
  const css = await read("src/styles.css");
  const parseBlock = (selector) => {
    const start = css.indexOf(selector);
    assert.ok(start >= 0, `missing selector ${selector}`);
    const open = css.indexOf("{", start);
    let depth = 1;
    let end = open;
    while (depth > 0 && end < css.length - 1) {
      end += 1;
      if (css[end] === "{") depth += 1;
      if (css[end] === "}") depth -= 1;
    }
    return css.slice(open + 1, end)
      .split(";")
      .map((line) => line.trim())
      .filter(Boolean);
  };
  const systemDark = parseBlock(':root:not([data-theme="light"])');
  const explicitDark = parseBlock(':root[data-theme="dark"]');
  const toMap = (lines) => Object.fromEntries(lines.map((line) => {
    const split = line.indexOf(":");
    return [line.slice(0, split).trim(), line.slice(split + 1).trim()];
  }));
  const systemMap = toMap(systemDark);
  const explicitMap = toMap(explicitDark);
  assert.equal(Object.keys(systemMap).length, 28);
  assert.deepStrictEqual(systemMap, explicitMap);
});

test("responsive stage scale keeps sparse scenes in the shared perceptual footprint", async () => {
  const css = await read("src/styles.css");
  // Network and Machine drawings share one box inside the stage frame at every size.
  assert.match(css, /\.scene-transport \.scene-view,\s*\.scene-representation \.scene-view,\s*\.scene-attention \.scene-view,\s*\.scene-action \.scene-view,\s*\.machine-section,\s*\.logic-section,\s*\.execution-section\s*\{[^}]*top: var\(--draw-top\);[^}]*right: var\(--draw-right\);[^}]*bottom: var\(--draw-bottom\);[^}]*left: var\(--draw-left\);/s);
  // The fabric and the Members record keep clear of the chapter list through the same box.
  assert.match(css, /\.fabric-section \{[^}]*left: var\(--draw-left\); right: var\(--draw-right\);/);
  assert.match(css, /\.member-rail \{[^}]*right: var\(--draw-right\);/s);
});

test("journey keeps the current scene structure and tiled FP32 GEMM source contract", async () => {
  const css = await read("src/styles.css");
  const html = await read("index.html");
  const fabric = await read("src/scenes/machine/fabric.js");
  const encoding = await read("src/scenes/encoding.js");
  const executionModule = await read("src/scenes/machine/execution.js");
  const kernel = await read("examples/tiled_matmul.cu");
  const metadata = JSON.parse(await read("examples/tiled_matmul.json"));
  const datapath = await read("src/scenes/machine/datapath.js");

  assert.match(css, /height:\s*4500svh/);
  assert.match(css, /min-height:\s*8400px/);
  assert.match(html, /<div class="scene-view">\s*<svg class="embedding" role="presentation"[^>]*><\/svg>/);
  assert.equal((html.match(/data-logic-stage=/g) || []).length, 0);
  assert.match(html, /<svg class="sequence" role="presentation"><\/svg>/);
  assert.equal((html.match(/class="facility-rack/g) || []).length, 6);
  assert.match(html, /class="facility-rack is-selected" data-rack="04" data-pair="0"/);
  assert.match(html, /class="intent-fragments"[^>]*>\s*<span>question<\/span><span>scope<\/span><span>send<\/span>/);
  assert.match(html, /<svg class="review-plate" role="presentation"[^>]*><\/svg>/);
  assert.match(html, /class="board-plane"><\/div>\s*<div class="package-assembly">\s*<div class="package-shell">/s);
  assert.match(html, /<svg id="logic-diagram"[^>]*aria-label="Simplified datapath of a tiled matrix multiply"><\/svg>/);
  assert.match(html, /href="examples\/tiled_matmul\.cu" target="_blank" rel="noopener"/);
  assert.match(fabric, /fabricLineState\(linePhase, index, FABRIC_FLASH_RANK\.get\(index\), discrete\)/);
  assert.match(html, /<svg id="fabric-diagram" viewBox="0 0 1000 520" role="presentation">\s*<g id="nvlink-lines"[^>]*><\/g>\s*<g id="fabric-nodes"[^>]*><\/g>\s*<g id="nccl-panel"[^>]*><\/g>/);
  assert.match(executionModule, /executionLineState\(progress, phaseLineCounts, COMPLETION_HOLDS, discrete, weights\)/);
  assert.match(encoding, /encodingLaneState\(local, index, discrete\)/);
  assert.match(encoding, /encodingResolution\(local, discrete\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);

  const viewportSyncStart = executionModule.indexOf("function followActiveLine");
  const viewportSyncEnd = executionModule.indexOf("return {", viewportSyncStart);
  assert.ok(viewportSyncStart >= 0 && viewportSyncEnd > viewportSyncStart);
  const viewportSync = executionModule.slice(viewportSyncStart, viewportSyncEnd);
  assert.match(viewportSync, /if \(discrete\) return;/);
  assert.match(viewportSync, /code\.scrollTop = executionViewportOffset/);
  assert.doesNotMatch(viewportSync, /window\.innerWidth/);
  assert.doesNotMatch(viewportSync, /scrollTop\s*=\s*0/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.execution-code\s*\{[^}]*overflow-y:\s*auto;/);

  const kernelLines = kernel.trimEnd().split(/\r?\n/);
  const metadataLines = metadata.lines;
  const displayLines = executionLinesFromHtml(html);
  assert.equal(metadata.name, "matmul_tiled_fp32");
  assert.equal(metadata.tile, 16);
  assert.equal(metadata.lineCount, kernelLines.length);
  assert.deepEqual(metadataLines.map(({ text }) => text), kernelLines);
  assert.deepEqual(phaseCounts(metadataLines, "phase"), [18, 8, 2, 6, 5]);
  assert.deepEqual(displayLines.map(({ op }) => op), metadataLines.map((_, index) => index));
  assert.deepEqual(displayLines.map(({ stage }) => stage), metadataLines.map(({ phase }) => phase));
  assert.deepEqual(displayLines.map(({ weight }) => weight), metadataLines.map(({ weight }) => weight));
  assert.deepEqual(displayLines.map(({ text }) => text), metadataLines.map(({ text }) => text));
  assert.match(displayLines.map(({ markup }) => markup).join("\n"), /<em class="cuda-keyword">/);
  assert.match(displayLines.map(({ markup }) => markup).join("\n"), /<em class="cuda-comment">/);
  assert.match(displayLines.map(({ markup }) => markup).join("\n"), /<em class="cuda-call">/);
  assert.match(kernel, /__global__ void matmul_tiled_fp32/);
  assert.match(kernel, /__shared__ float As\[TILE\]\[TILE\]/);
  assert.match(kernel, /fmaf\(As\[ty\]\[k\], Bs\[k\]\[tx\], acc\)/);
  assert.match(kernel, /if \(row < M && col < N\)/);

  assert.match(datapath, /export function createTiledDatapath\(root\)/);
  assert.match(datapath, /root\.replaceChildren\(\)/);
  assert.match(datapath, /const STAGE_ORDER = Object\.freeze\(\["index", "load", "barrier", "compute", "store"\]\)/);
  assert.match(datapath, /data-rtl-block/);
  assert.match(datapath, /data-mac-cell/);
  const blocksBlock = datapath.match(/const BLOCKS = Object\.freeze\(\[([\s\S]*?)\n\]\);/)?.[1];
  assert.ok(blocksBlock);
  assert.deepEqual(
    [...blocksBlock.matchAll(/\["([^"]+)", "([^"]+)", \[[^\]]*\], "([^"]+)"/g)].map(([, key, label, stage]) => [key, label, stage]),
    [
      ["address", "Address", "index"],
      ["global", "Global memory", "load"],
      ["shared", "Shared memory", "load"],
      ["barrier", "Sync", "barrier"],
      ["mac", "Multiply-add", "compute"],
      ["acc", "Accumulators", "compute"],
      ["bounds", "Bounds check", "store"],
      ["output", "Global memory", "store"],
    ],
  );
  const factoryCall = datapath.indexOf("const rtl = createTiledDatapath(diagram);");
  const firstGeneratedSelector = datapath.indexOf('querySelectorAll("[data-logic-stage]")', factoryCall);
  assert.ok(factoryCall >= 0 && factoryCall < firstGeneratedSelector);
});

test("Attention renders a uniform causal prefix and encodes no numeric weights", async () => {
  const attention = await read("src/scenes/attention.js");
  const runtime = await runtimeSources();
  const css = await read("src/styles.css");
  const renderStart = attention.indexOf("render(local, discrete)");
  const renderEnd = attention.indexOf("carrierEntry(", renderStart);
  assert.ok(renderStart >= 0 && renderEnd > renderStart);
  const renderAttention = attention.slice(renderStart, renderEnd);
  assert.doesNotMatch(runtime, /\battentionWeights\b|softmax/);
  // Query n uses keys and values 1 to n, all in one class-driven style.
  assert.match(renderAttention, /const visible = key <= row && row <= revealed;/);
  assert.match(renderAttention, /parts\.values\.forEach\(\(row, index\) => row\.classList\.toggle\("is-active", index <= revealed\)\);/);
  assert.doesNotMatch(renderAttention, /style\.(strokeWidth|opacity|fill)/);
  assert.equal((css.match(/\.attention-plate \.score\.is-visible \{/g) || []).length, 1);
});

test("NVIDIA CUDA sample excerpt retains its upstream notice", async () => {
  const notice = await read("research/vendor-notices/NVIDIA-cuda-samples-BSD-3-Clause.txt");
  assert.match(notice, /Copyright \(c\) 2022, NVIDIA CORPORATION/);
  assert.match(notice, /Redistribution and use in source and binary forms/);
});

// Source stays unversioned; scripts/build_site.py adds the build's version to
// every stylesheet, script and module import in the export.
test("HTML has no external runtime dependency or hand-versioned asset URL", async () => {
  const html = await read("index.html");
  assert.doesNotMatch(html, /(?:src|href)="https?:\/\//);
  assert.match(html, /href="\.\/src\/styles\.css"/);
  assert.match(html, /src="\.\/src\/main\.js"/);
  assert.doesNotMatch(html, /\?v=/);
  const runtime = await runtimeSources();
  assert.match(await read("src/main.js"), /from "\.\/progress\.js";/);
  assert.doesNotMatch(runtime, /\?v=|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
  const pkg = JSON.parse(await read("package.json"));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
});

test("source links carry a known title or the document's own locator, never an invented one", async () => {
  const transcript = await read("src/transcript.js");
  const data = JSON.parse(await read("content/prototype-content.json"));
  const { SOURCE_TITLES, sourceTitle } = await import(new URL("../src/sources.js", import.meta.url));
  assert.match(transcript, /owner\.textContent = sourceTitle\(source\)/);
  assert.doesNotMatch(transcript, /source\.ownerOrPublisher/);
  const ids = new Set(data.sources.map(({ sourceId }) => sourceId));
  assert.ok(Object.keys(SOURCE_TITLES).every((id) => ids.has(id)), "titles belong to existing source records");
  const externalSources = data.sources.filter((source) => /^https?:\/\//.test(source.canonicalLocator));
  assert.ok(externalSources.length >= 1);
  assert.ok(externalSources.every((source) => typeof source.publisherOrOwner === "string" && source.publisherOrOwner.trim().length > 0));
  for (const source of externalSources) {
    const title = sourceTitle(source);
    assert.ok(title.trim().length > 0);
    // Without a recorded title, the label comes from the locator itself.
    if (!(source.sourceId in SOURCE_TITLES)) assert.ok(source.canonicalLocator.includes(title.replace(/^arXiv:/, "")));
  }
});

test("prototype data is card-free and source-backed", async () => {
  const data = JSON.parse(await read("content/prototype-content.json"));
  assert.equal(data.schemaVersion, "2.1.0");
  assert.equal(data.mainlineBeats.length, 7);
  assert.equal(data.mainlineTransitions.length, 6);
  assert.equal(data.members.length, 0);
  assert.equal(data.projects.length, 0);
  assert.equal(data.overlayCardAssignments.length, 0);
  assert.ok(data.sources.length >= 16);
  const machine = data.mainlineBeats.find((beat) => beat.beatKey === "machine");
  assert.ok(machine.sourceRecordIds.includes("source:doe-datacenter-thermal"));
  assert.ok(machine.sourceRecordIds.includes("source:nvidia-fabric-manager"));
  assert.ok(machine.sourceRecordIds.includes("source:nvidia-nccl-collectives"));
  assert.ok(machine.sourceRecordIds.includes("source:nvidia-ptx"));
  assert.equal(data.sources.find((source) => source.sourceId === "source:doe-datacenter-thermal").availabilityState, "available");
  for (const beat of data.mainlineBeats) {
    assert.ok(beat.claimRecordIds.length >= 1);
    assert.ok(beat.explicitNonClaimCopyIds.length >= 1);
  }
});
