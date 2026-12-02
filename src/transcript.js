// The text version: each step in order, what its sources say, its limits, and
// links to the documents, without the visual stage.
import { appendListItems, appendText } from "./dom.js";
import { sourceTitle } from "./sources.js";

// Machine's entries are split into titled parts at these opening phrases.
export const MACHINE_FUNCTION_SECTIONS = Object.freeze([
  ["Data center", "The model server is one"],
  ["Inside one server", "Inside the server, an HGX"],
  ["GPU", "Each GPU package places"],
  ["Kernel", "The kernel shown is"],
]);
export const MACHINE_LIMIT_SECTIONS = Object.freeze([
  ["Separate views", "Each part is drawn from its own sources"],
  ["Simplifications", "The racks, board"],
  ["Datapath and kernel", "The datapath is a teaching drawing"],
]);

// Split text before each section's opening phrase. The first part carries no
// heading; a phrase that is missing leaves its text in the previous part.
export function splitSections(text, sections) {
  const starts = sections
    .map(([title, opening], index) => ({ title, at: index === 0 ? 0 : text.indexOf(opening) }))
    .filter(({ at }, index, list) => at >= 0 && (index === 0 || at > list[index - 1].at));
  return starts.map(({ title, at }, index) => ({
    title: index === 0 ? null : title,
    text: text.slice(at, starts[index + 1]?.at ?? text.length).trim(),
  }));
}

// Split a bilingual "한글 / ENGLISH" label so each script has its own language.
function appendBilingualLabel(parent, className, label) {
  const [korean, english] = label.split(" / ");
  const element = document.createElement("span");
  element.className = `label-chip ${className}`;
  const ko = document.createElement("span");
  ko.lang = "ko";
  ko.textContent = korean;
  const en = document.createElement("span");
  en.lang = "en";
  en.textContent = english;
  element.append(ko, document.createTextNode(" / "), en);
  parent.append(element);
  return element;
}

function sectionedParagraphs(text, sections) {
  const fragment = document.createDocumentFragment();
  splitSections(text, sections).forEach(({ title, text: part }) => {
    if (title) appendText(fragment, "h4", "", title);
    appendText(fragment, "p", "", part);
  });
  return fragment;
}

export async function loadPrototypeContent() {
  const response = await fetch("./content/prototype-content.json", { cache: "no-store" });
  if (!response.ok) throw new Error(`Prototype content failed to load: ${response.status}`);
  const data = await response.json();
  if (!data || data.schemaVersion !== "2.1.0") throw new Error("Unsupported prototype dataset");
  if (data.mainlineBeats?.length !== 7 || data.mainlineTransitions?.length !== 6) {
    throw new Error("The authored mainline must contain seven beats and six handoffs");
  }
  if (data.members.length || data.projects.length || data.overlayCardAssignments.length) {
    throw new Error("The card-free release data must not contain member, project, or assignment data");
  }
  return data;
}

export function renderResearchAreas(areas) {
  appendListItems(document.querySelector(".work-index-areas [data-research-areas]"), areas);
}

function sourceLink(source) {
  const item = document.createElement("li");
  const title = sourceTitle(source);
  if (/^https?:\/\//.test(source.canonicalLocator)) {
    const link = appendText(item, "a", "", title);
    link.href = source.canonicalLocator;
    link.rel = "noreferrer";
  } else {
    appendText(item, "span", "", title);
  }
  item.append(`, ${source.publisherOrOwner}`);
  return item;
}

export function renderTranscript(data, chapters) {
  const claims = new Map(data.claims.map((record) => [record.claimId, record]));
  const copies = new Map(data.copyBlocks.map((record) => [record.copyId, record]));
  const sources = new Map(data.sources.map((record) => [record.sourceId, record]));
  const transcript = document.querySelector("#beat-transcript");

  data.mainlineBeats.forEach((beat) => {
    const item = document.createElement("li");
    item.className = "transcript-beat";
    item.id = `transcript-${beat.beatKey}`;
    const chapterIndices = chapters.flatMap((chapter, index) => chapter.beat === beat.ordinal - 1 ? [index] : []);
    const first = String(chapterIndices[0] + 1).padStart(2, "0");
    const last = String(chapterIndices.at(-1) + 1).padStart(2, "0");
    appendText(item, "span", "ordinal", first === last ? first : `${first}–${last}`);
    const main = document.createElement("div");
    main.lang = "en";
    appendText(main, "h3", "", chapterIndices.map(index => chapters[index].label).join(" · "));
    const machine = beat.beatKey === "machine";
    if (machine) main.append(sectionedParagraphs(beat.narrativeFunction, MACHINE_FUNCTION_SECTIONS));
    else appendText(main, "p", "function", beat.narrativeFunction);
    item.append(main);
    const scope = document.createElement("div");
    scope.className = "scope-block";
    const claim = claims.get(beat.claimRecordIds[0]);
    const nonclaim = copies.get(beat.explicitNonClaimCopyIds[0]);
    appendBilingualLabel(scope, "scope-label", "출처 / SOURCES");
    appendText(scope, "p", "scope", claim.claimText).lang = "en";
    const cited = document.createElement("ul");
    cited.className = "cited";
    cited.lang = "en";
    claim.sourceRecordIds.filter((id) => id !== "source:scenario-v2" && sources.has(id)).forEach((id) => cited.append(sourceLink(sources.get(id))));
    scope.append(cited);
    appendBilingualLabel(scope, "limit-label", "한계 / LIMITS");
    if (machine) {
      const limitBlock = document.createElement("div");
      limitBlock.className = "limit";
      limitBlock.lang = "en";
      limitBlock.append(sectionedParagraphs(nonclaim.text, MACHINE_LIMIT_SECTIONS));
      scope.append(limitBlock);
    } else {
      appendText(scope, "p", "limit", nonclaim.text).lang = "en";
    }
    item.append(scope);
    transcript.append(item);
  });
}

export function renderSources(data) {
  const list = document.querySelector("#source-list");
  const korean = /[가-힣]/;
  data.sources.filter((source) => /^https?:\/\//.test(source.canonicalLocator)).forEach((source, index) => {
    const item = document.createElement("li");
    item.className = "source-item";
    appendText(item, "span", "source-index", String(index + 1).padStart(2, "0"));
    const body = document.createElement("div");
    body.lang = "en";
    const owner = document.createElement("a");
    owner.href = source.canonicalLocator;
    owner.rel = "noreferrer";
    owner.textContent = sourceTitle(source);
    if (korean.test(owner.textContent)) owner.lang = "ko";
    body.append(owner);
    appendText(body, "p", "", `${source.publisherOrOwner}. ${source.preciseLocators.join("; ")}`);
    item.append(body);
    list.append(item);
  });
}
