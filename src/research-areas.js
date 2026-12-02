// The society's working research taxonomy, shown in Society and the transcript.
export const RESEARCH_AREAS = Object.freeze([
  "Networks & Distributed Computing",
  "Systems & Kernel Software",
  "Architecture & Accelerated Computing",
  "Machine Learning & LLM Theory",
  "AI Systems & Inference",
  "Evaluation, Harnesses & Benchmarks",
]);

// The research area named in each scene's corner label. Machine names the
// area of whichever section is on screen; Society lists all areas itself.
export const SCENE_AREAS = Object.freeze({
  intent: { anchor: "top-left", timeline: [[0, "Human–System Interaction"]] },
  transport: { anchor: "top-left", timeline: [[0, "Networks & Distributed Computing"]] },
  machine: {
    anchor: "top-left",
    timeline: [
      [0, "Cluster & Facility Systems"],
      [0.18, "Interconnects & Collective Communication"],
      [0.4, "GPU Architecture & Memory Systems"],
      [0.58, "RTL & Datapath Design"],
      [0.78, "Kernel & Runtime Optimization"],
    ],
  },
  representation: { anchor: "top-left", timeline: [[0, "Multimodal Representation Learning"]] },
  attention: { anchor: "bottom-left", timeline: [[0, "LLM Theory & Sequence Modeling"]] },
  action: { anchor: "bottom-left", timeline: [[0, "Evaluation, Harnesses & Control"]] },
  collective: { anchor: "existing", timeline: [[0, "Research Community & Collaboration"]] },
});
