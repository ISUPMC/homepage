// Display titles for the dataset's sources. Only documents whose titles are
// certain are named; the rest are shown by their arXiv number or file name.
export const SOURCE_TITLES = Object.freeze({
  "source:html-forms": "HTML Standard: Forms",
  "source:rfc9110": "RFC 9110: HTTP Semantics",
  "source:rfc7567": "RFC 7567: Active Queue Management",
  "source:amd-mi300": "AMD Instinct MI300 Series microarchitecture",
  "source:nvidia-fabric-manager": "Fabric Manager User Guide",
  "source:nvidia-nccl-collectives": "NCCL User Guide: Collective Operations",
  "source:nvidia-cuda-programming": "CUDA Programming Guide",
  "source:nvidia-cuda-tiled-matmul": "CUDA C++ Best Practices Guide",
  "source:nvidia-ptx": "Parallel Thread Execution ISA",
  "source:vit": "An Image Is Worth 16x16 Words",
  "source:combined-2d-3d": "A Survey of Designs for Combined 2D+3D Visual Representations",
  "source:attention": "Attention Is All You Need",
  "source:nist-ai-rmf": "AI Risk Management Framework (AI RMF 1.0)",
  "source:wcag22": "Web Content Accessibility Guidelines 2.2",
});

// Internal design notes are a source for the repository, not for readers.
const INTERNAL = new Set(["source:scenario-v2"]);

// Within Machine, each source appears during the section it supports.
const MACHINE_WINDOWS = Object.freeze({
  "source:doe-datacenter-thermal": [0, .18],
  "source:nvidia-fabric-manager": [.18, .4],
  "source:nvidia-nccl-collectives": [.18, .4],
  "source:amd-mi300": [.4, .58],
  "source:nvidia-cuda-programming": [.58, .78],
  "source:nvidia-ptx": [.58, .78],
  "source:nvidia-cuda-tiled-matmul": [.78, 1],
});

function locatorName(locator) {
  try {
    const url = new URL(locator);
    const name = url.pathname.split("/").filter(Boolean).at(-1);
    if (!name) return null;
    return url.hostname.endsWith("arxiv.org") ? `arXiv:${name}` : name;
  } catch {
    return null;
  }
}

export function sourceTitle(source) {
  return SOURCE_TITLES[source.sourceId] ?? locatorName(source.canonicalLocator) ?? source.preciseLocators[0];
}

// One card pool per beat, in beat order, with each card's visible window.
export function sourceCards(data) {
  const sources = new Map(data.sources.map((source) => [source.sourceId, source]));
  return data.mainlineBeats.map((beat) => ({
    scene: beat.beatKey,
    cards: beat.sourceRecordIds.filter((id) => !INTERNAL.has(id) && sources.has(id)).map((id) => {
      const source = sources.get(id);
      const [start, end] = MACHINE_WINDOWS[id] ?? [0, 1];
      const span = end - start;
      return {
        id,
        publisher: source.publisherOrOwner,
        title: sourceTitle(source),
        locator: source.preciseLocators.filter((locator) => locator !== sourceTitle(source)).slice(0, 2).join("; "),
        revealStart: start + span * .08,
        revealEnd: start + span * .2,
        retireStart: start + span * .86,
        retireEnd: start + span * .97,
      };
    }),
  }));
}
