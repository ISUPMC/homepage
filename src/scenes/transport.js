import { clamp, phase } from "../math.js";
import { svgFrame } from "../frames.js";
import { svg } from "../dom.js";

const PARTIES = Object.freeze(["Browser", "Gateway", "Queue", "Model server"]);
const AHEAD = 3;
const FALLBACK_FRAME = Object.freeze({ x1: 17, y1: 40, x2: 40, y2: 40 });

// Message sequence: forward, enqueue, wait while earlier requests leave, dispatch, run.
export function transportStaging(local, reduced = false) {
  return {
    forward: reduced ? 1 : phase(local, .05, .2),
    enqueue: reduced ? 1 : phase(local, .2, .3),
    wait: reduced ? 1 : phase(local, .3, .62),
    dispatch: reduced ? 1 : phase(local, .62, .74),
    run: reduced ? 1 : phase(local, .74, .87),
  };
}

function geometry(tall) {
  return tall
    ? { box: [600, 900], xs: [70, 215, 375, 530], head: 60, headW: 128, m1: 170, m2: 250, qBottom: 610, m3: 650, end: 870, slotX: 405, slotW: 170, slotH: 50, size: 21 }
    : { box: [1000, 620], xs: [110, 370, 630, 890], head: 46, headW: 170, m1: 140, m2: 210, qBottom: 440, m3: 472, end: 596, slotX: 662, slotW: 150, slotH: 40, size: 17 };
}

export function createTransportScene(root) {
  const diagram = root.querySelector(".sequence");
  let tall;
  let g;
  let parts = {};

  function arrow(layer, x1, x2, y, label) {
    const group = layer.appendChild(svg("g", { class: "message" }));
    const line = group.appendChild(svg("line", { x1, y1: y, x2: x1, y2: y }));
    const head = group.appendChild(svg("path", { class: "message-head", d: `M${x2} ${y}l-11 -6v12z` }));
    const text = group.appendChild(svg("text", { x: (x1 + x2) / 2, y: y - 12, "text-anchor": "middle", "font-size": g.size }, label));
    return { group, line, head, text, x1, x2, y };
  }

  function build(isTall) {
    tall = isTall;
    g = geometry(tall);
    diagram.replaceChildren();
    diagram.setAttribute("viewBox", `0 0 ${g.box[0]} ${g.box[1]}`);
    const lifelines = diagram.appendChild(svg("g", { class: "lifelines" }));
    PARTIES.forEach((name, index) => {
      const x = g.xs[index];
      lifelines.append(svg("line", { class: "lifeline", x1: x, y1: g.head + 22, x2: x, y2: g.end }));
      lifelines.append(svg("rect", { class: "party", x: x - g.headW / 2, y: g.head - 22, width: g.headW, height: 44 }));
      const words = tall && name.includes(" ") ? name.split(" ") : [name];
      const size = words.length > 1 ? g.size - 3 : g.size + 1;
      words.forEach((word, line) => lifelines.append(svg("text", {
        class: "party-name", x, y: g.head + size * .34 + (line - (words.length - 1) / 2) * (size + 2), "text-anchor": "middle", "font-size": size,
      }, word)));
    });
    const messages = diagram.appendChild(svg("g", { class: "messages" }));
    const queueBar = messages.appendChild(svg("rect", { class: "activation", x: g.xs[2] - 8, y: g.m2, width: 16, height: 0 }));
    const serverBar = messages.appendChild(svg("rect", { class: "activation", x: g.xs[3] - 8, y: g.m3, width: 16, height: 0 }));
    const m1 = arrow(messages, g.xs[0], g.xs[1], g.m1, "POST /ask");
    const m2 = arrow(messages, g.xs[1], g.xs[2], g.m2, "Add to queue");
    const m3 = arrow(messages, g.xs[2], g.xs[3], g.m3, "Send when free");
    const slots = diagram.appendChild(svg("g", { class: "queue-slots" }));
    const requests = Array.from({ length: AHEAD + 1 }, (_, index) => {
      const ours = index === AHEAD;
      const group = slots.appendChild(svg("g", { class: ours ? "queued is-ours" : "queued" }));
      group.append(svg("rect", { width: g.slotW, height: g.slotH }));
      group.append(svg("text", { x: 14, y: g.slotH / 2 + 6, "font-size": g.size - 1 }, ours ? "This request" : "Earlier request"));
      return group;
    });
    const ahead = slots.appendChild(svg("text", { class: "queue-count", x: g.slotX, "font-size": g.size - 1 }, ""));
    const runLabel = messages.appendChild(svg("text", { class: "run-label", x: g.xs[3] - 16, y: g.end - 8, "text-anchor": "end", "font-size": g.size }, "Runs the model"));
    parts = { m1, m2, m3, queueBar, serverBar, requests, ahead, runLabel };
  }

  function slotY(slot) {
    return g.m2 + 16 + slot * (g.slotH + 10);
  }

  // Each earlier request slides out in the first half of its turn; the rest
  // move up a slot in the second half.
  function queuePose(wait) {
    const turns = wait * AHEAD;
    const turn = Math.min(AHEAD - 1, Math.floor(turns));
    const moved = turns >= AHEAD ? AHEAD : turn + clamp((turns - turn - .5) * 2);
    return { turns, moved };
  }

  // The request leaves its slot, then the dispatch message is drawn.
  function dispatchPose(dispatch) {
    return { leave: clamp(dispatch / .4), line: clamp((dispatch - .6) / .4) };
  }

  function drawMessage(message, progress) {
    message.line.setAttribute("x2", String(message.x1 + (message.x2 - message.x1) * progress));
    message.head.style.opacity = progress >= .98 ? "1" : "0";
    message.text.style.opacity = String(clamp(progress * 3));
    message.group.style.opacity = progress > 0 ? "1" : "0";
  }

  function messageFrame(message, progress, stageRect) {
    const x = message.x1 + (message.x2 - message.x1) * progress;
    return svgFrame(diagram, message.x1, message.y, x, message.y, stageRect, FALLBACK_FRAME);
  }

  // Beside the queue's activation bar, as long as the request has waited.
  function waitFrame(wait, stageRect) {
    const x = g.xs[2] + 13;
    return svgFrame(diagram, x, g.m2, x, g.m2 + (g.qBottom - g.m2) * Math.max(.04, wait), stageRect, FALLBACK_FRAME);
  }

  function ensureLayout() {
    const rect = root.querySelector(".scene-view").getBoundingClientRect();
    const isTall = rect.height > rect.width * 0.95;
    if (isTall !== tall) build(isTall);
  }

  return {
    layers: [root],

    render(local, discrete) {
      ensureLayout();
      const pose = transportStaging(local, discrete);
      drawMessage(parts.m1, pose.forward);
      drawMessage(parts.m2, pose.enqueue);
      const dispatch = dispatchPose(pose.dispatch);
      drawMessage(parts.m3, dispatch.line);
      parts.queueBar.setAttribute("height", String((g.qBottom - g.m2) * (pose.enqueue >= 1 ? Math.max(pose.wait, .04) : 0)));
      parts.serverBar.setAttribute("height", String((g.end - g.m3) * pose.run));
      const { turns, moved } = queuePose(pose.wait);
      const queued = pose.enqueue > .5 ? 1 : 0;
      parts.requests.forEach((group, index) => {
        const ours = index === AHEAD;
        const leaving = ours ? dispatch.leave : clamp((turns - index) * 2);
        group.setAttribute("transform", `translate(${g.slotX + leaving * 40} ${slotY(Math.max(0, index - moved))})`);
        group.style.opacity = String(queued * (1 - leaving));
      });
      const remaining = AHEAD - Math.min(AHEAD, Math.floor(turns + .5));
      parts.ahead.setAttribute("y", String(slotY(AHEAD - moved) + g.slotH + g.size + 12));
      parts.ahead.textContent = !queued || pose.dispatch > 0 ? "" : remaining > 0 ? `${remaining} ${remaining === 1 ? "request" : "requests"} ahead` : "Next in line";
      parts.runLabel.style.opacity = String(pose.run);
    },

    carrierEntry(stageRect) {
      ensureLayout();
      return messageFrame(parts.m1, .02, stageRect);
    },

    carrierFrame(local, stageRect, discrete) {
      ensureLayout();
      const pose = transportStaging(local, discrete);
      const run = svgFrame(diagram, g.xs[3], g.m3, g.xs[3], g.m3 + (g.end - g.m3) * Math.max(.02, pose.run), stageRect, FALLBACK_FRAME);
      if (discrete) return run;
      // The line follows the chart itself: each message as it is drawn, the
      // queue's bar while the request waits, then the model server's bar.
      if (local < .2) return messageFrame(parts.m1, Math.max(.02, pose.forward), stageRect);
      if (local < .3) return messageFrame(parts.m2, Math.max(.02, pose.enqueue), stageRect);
      const line = dispatchPose(pose.dispatch).line;
      if (local < .74 && line === 0) return waitFrame(pose.wait, stageRect);
      if (local < .74) return messageFrame(parts.m3, Math.max(.02, line), stageRect);
      return run;
    },

    // The head fills when the model starts running the request.
    carrierEmphasis(local, discrete) {
      return transportStaging(local, discrete).run;
    },
  };
}
