import { clamp, phase } from "../math.js";
import { frameFromPixels, horizontalFrame, lerpFrame } from "../frames.js";

const PHRASE = "What limits how fast a model runs on one GPU?";
const WORDS = Object.freeze(PHRASE.split(" "));
const FALLBACK_FRAME = Object.freeze({ x1: 22, y1: 78, x2: 22, y2: 62 });

// The question is typed while its parts are named, then its caret commits to the field edge.
export function intentStaging(local, characterCount, reduced = false) {
  return {
    characters: reduced ? characterCount : Math.min(characterCount, Math.max(4, Math.floor(phase(local, .03, .56) * characterCount))),
    focus: reduced || local >= .64 ? 2 : local >= .36 ? 1 : 0,
    collapse: reduced ? 1 : phase(local, .64, .70),
    commit: reduced ? 1 : phase(local, .70, .79),
    fragmentReveal: [0, 1, 2].map(index => reduced ? 1 : phase(local, .04 + index * .06, .25 + index * .06)),
  };
}

export function createIntentScene(root) {
  const copy = root.querySelector("#intent-copy");
  const field = root.querySelector(".intent-field");
  const fragments = [...root.querySelectorAll(".intent-fragments span")];
  const words = [];
  let cursor = { word: 0, characters: 4 };

  copy.replaceChildren();
  WORDS.forEach((word, index) => {
    if (index) copy.append(document.createTextNode(" "));
    const span = document.createElement("span");
    span.className = "intent-word";
    span.textContent = word;
    copy.append(span);
    words.push(span);
  });

  function caretFrame(stageRect) {
    const word = words[cursor.word];
    if (!word?.firstChild) return { ...FALLBACK_FRAME };
    const range = document.createRange();
    range.setStart(word.firstChild, 0);
    range.setEnd(word.firstChild, cursor.characters);
    const line = [...range.getClientRects()].at(-1);
    if (!line) return { ...FALLBACK_FRAME };
    const offset = Math.min(6, stageRect.width * .0045);
    return frameFromPixels(line.right + offset, line.top, line.right + offset, line.bottom, stageRect);
  }

  return {
    layers: [root],

    render(local, discrete) {
      const pose = intentStaging(local, PHRASE.length, discrete);
      let start = 0;
      words.forEach((word, index) => {
        const count = Math.min(WORDS[index].length, Math.max(0, pose.characters - start));
        word.style.opacity = count ? "1" : "0";
        if (count) {
          cursor = { word: index, characters: count };
          if (count === WORDS[index].length) word.style.clipPath = "none";
          else {
            const range = document.createRange();
            range.setStart(word.firstChild, 0);
            range.setEnd(word.firstChild, count);
            const width = word.getBoundingClientRect().width;
            const visible = range.getBoundingClientRect().width;
            word.style.clipPath = `inset(-.3em ${100 - clamp(visible / Math.max(1, width)) * 100}% -.3em -.04em)`;
          }
        }
        start += WORDS[index].length + 1;
      });
      fragments.forEach((fragment, index) => {
        const reveal = pose.fragmentReveal[index];
        fragment.style.transform = `translateX(${(1 - reveal) * 18}px)`;
        fragment.style.opacity = String(discrete ? 1 : reveal * (pose.focus === index ? 1 : .55));
      });
      field.dataset.committed = String(discrete || pose.commit > .98);
    },

    carrierEntry: caretFrame,

    // The caret collapses onto the field's lower edge, then spans it.
    carrierFrame(local, stageRect, discrete) {
      const pose = intentStaging(local, PHRASE.length, discrete);
      const caret = caretFrame(stageRect);
      const bounds = field.getBoundingClientRect();
      const y = (bounds.bottom - stageRect.top) / stageRect.height * 100;
      const point = { x1: caret.x1, y1: y, x2: caret.x2, y2: y };
      const committed = horizontalFrame(bounds, bounds.bottom, stageRect);
      if (discrete) return committed;
      if (local < .70) return lerpFrame(caret, point, pose.collapse);
      return lerpFrame(point, committed, pose.commit);
    },

    carrierEmphasis(local, discrete) {
      return intentStaging(local, PHRASE.length, discrete).commit;
    },
  };
}
