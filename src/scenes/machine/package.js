import { clamp, phase } from "../../math.js";
import { frameFromPixels } from "../../frames.js";

// The package rises off the board, then the compute dies lift off their I/O dies.
export function packageExplodeState(local, discrete = false) {
  const t = clamp(local);
  const rise = discrete ? 1 : phase(t, .42, .47);
  const lift = discrete ? 1 : phase(t, .485, .545);
  return {
    rise,
    lift,
    assembly: { y: 60 * (1 - rise), scale: .92 + .08 * rise },
    shell: { tiltX: 62 - 8 * rise, roll: -4 * rise, depth: rise },
    iodZ: 8 * lift,
    xcdZ: 38 * lift,
    hbmZ: 18 * lift,
  };
}

// The existing compute surface becomes the viewport; RTL begins only after cover.
export function packageScreenState(local, reduced = false) {
  const active = !reduced && local >= .525 && local < .64;
  const zoom = active ? phase(local, .525, .61) : 0;
  return {
    active,
    zoom,
    flatten: phase(zoom, 0, .55),
    centre: phase(zoom, 0, .55),
    surroundings: 1 - phase(zoom, .08, .48),
    label: 1 - phase(zoom, .25, .55),
    detail: 1 - phase(zoom, .65, .88),
    rtl: phase(zoom, .82, 1),
    surface: 1 - phase(local, .615, .64),
    carrier: zoom < .55 ? 1 - phase(zoom, .04, .2) : phase(zoom, .88, 1),
  };
}

// Modelled on the AMD Instinct MI300 layout: compute dies stacked on four I/O
// dies, with eight HBM stacks beside them. Proportions are simplified.
export function createPackage(section) {
  const assembly = section.querySelector(".package-assembly");
  const shell = section.querySelector(".package-shell");
  const computeDie = section.querySelector(".compute-die");
  const iods = [...computeDie.querySelectorAll(".iod")];
  const xcds = [...computeDie.querySelectorAll(".iod b")];
  const hbms = [...section.querySelectorAll(".hbm-stack i")];
  const hbmLeft = section.querySelector(".hbm-left");
  const labels = Object.fromEntries([...section.querySelectorAll("[data-label]")].map((label) => [label.dataset.label, label]));
  // Zero-size markers at the shell's projected front corners carry the carrier.
  const edges = ["start", "end"].map(edge => {
    const point = document.createElement("i");
    point.className = `package-edge package-edge-${edge}`;
    shell.append(point);
    return point;
  });

  // Flatten the live compute face, then centre and scale it to cover the view.
  function applyScreen(screen) {
    if (!screen.active) return;
    section.style.setProperty("--screen-surroundings", String(screen.surroundings));
    section.style.setProperty("--screen-label", String(screen.label));
    section.style.setProperty("--screen-detail", String(screen.detail));
    // Read the live face after flattening but before the outer camera transform,
    // then centre and scale it to cover the diagram view beside the plate.
    const parent = section.getBoundingClientRect();
    const face = computeDie.getBoundingClientRect();
    const viewport = section.parentElement.getBoundingClientRect();
    const height = Math.min(viewport.height, window.innerHeight);
    if (face.width <= 1 || face.height <= 1) return;
    const cx = face.left + face.width / 2;
    const cy = face.top + face.height / 2;
    const targetX = viewport.left + viewport.width / 2;
    const targetY = viewport.top + height / 2;
    const cover = Math.max(viewport.width / face.width, height / face.height) * 1.2;
    const scale = 1 + (cover - 1) * screen.zoom;
    const x = cx + (targetX - cx) * screen.centre;
    const y = cy + (targetY - cy) * screen.centre;
    const tx = x - parent.left - (cx - parent.left) * scale;
    const ty = y - parent.top - (cy - parent.top) * scale;
    section.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
  }

  // Callouts stay flat and readable above the tilted package's far edge. When
  // the two would collide, the compute label moves below the near edge.
  function placeLabels(opacity) {
    const parent = section.getBoundingClientRect();
    const outline = shell.getBoundingClientRect();
    const hbm = hbmLeft.getBoundingClientRect();
    const compute = computeDie.getBoundingClientRect();
    const hbmLeftEdge = hbm.left - parent.left;
    const computeCentre = compute.left - parent.left + compute.width / 2;
    const collide = hbmLeftEdge + labels.hbm.offsetWidth + 16 > computeCentre - labels.compute.offsetWidth / 2;
    const above = outline.top - parent.top - 34;
    Object.assign(labels.hbm.style, { left: `${hbmLeftEdge}px`, top: `${above}px`, opacity: String(opacity) });
    Object.assign(labels.compute.style, { left: `${computeCentre}px`, top: `${collide ? outline.bottom - parent.top + 14 : above}px`, opacity: String(opacity) });
  }

  return {
    render(local, discrete, alpha, screen) {
      section.classList.toggle("is-screen-transition", screen.active);
      const pose = packageExplodeState(local, discrete);
      const flat = 1 - screen.flatten;
      section.style.opacity = String(screen.active ? screen.surface : alpha);
      section.style.transform = "none";
      assembly.style.transform = `translate3d(0, ${pose.assembly.y}px, 0) scale(${pose.assembly.scale})`;
      shell.style.transform = `rotateX(${pose.shell.tiltX * flat}deg) rotateZ(${pose.shell.roll * flat}deg)`;
      shell.style.setProperty("--package-depth", String(pose.shell.depth * flat));
      computeDie.style.transform = `translateZ(${pose.iodZ * flat}px)`;
      iods.forEach((iod) => { iod.style.boxShadow = `${3 * pose.lift * flat}px ${4 * pose.lift * flat}px 0 var(--shadow-wash)`; });
      xcds.forEach((xcd) => {
        xcd.style.transform = `translateZ(${pose.xcdZ * flat}px)`;
        xcd.style.boxShadow = `${6 * pose.lift * flat}px ${8 * pose.lift * flat}px 0 var(--shadow-wash)`;
      });
      hbms.forEach((hbm) => { hbm.style.transform = `translateZ(${pose.hbmZ * flat}px)`; });
      applyScreen(screen);
      placeLabels(discrete ? 1 : pose.rise * clamp(1 - screen.zoom * 4));
    },

    // The shell's projected front edge.
    carrierPath(stageRect) {
      const [start, end] = edges.map(point => point.getBoundingClientRect());
      return [frameFromPixels(start.left, start.top, end.left, end.top, stageRect)];
    },
  };
}
