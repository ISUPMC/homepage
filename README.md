# 초정밀모델제어학회

A dependency-free grayscale technical journey with native scrolling, nine navigation chapters and clipped source notes.

**Public site: http://147.46.112.157:4173/**

Question → Network → Data center → GPU → Kernel → Encoding → Attention → Review → Society

The design is the original grayscale site with newer Network, Data center, GPU and Kernel drawings (see [CURRENT_DESIGN.md](CURRENT_DESIGN.md)). The authored journey is 42 seconds; the three Machine chapters together take 18 seconds. Encoding connects text, image and audio examples to six feature-vector glyphs, matching Attention. Notes float, rotate and circulate in small shuffled subsets and cite the scene's sources. There is no separate Spatial version or Three.js dependency.

## Run

Python 3.10+ and Node.js 20+ are sufficient to build and serve the site. No frontend packages, bundler or CDN are required.

```sh
npm run build
npm run preview          # http://127.0.0.1:4174/ — built site
npm run serve            # http://127.0.0.1:4175/ — local source, instead
```

`main` and the repository root are canonical. The public service serves only `dist/`; see [DEPLOYMENT.md](DEPLOYMENT.md). Generated exports are not committed.

## Verify

Validation uses Python development dependencies and Chromium:

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
npm run verify
```

`verify` runs the Node tests and schema validator, builds the current checkout into its own task folder, and starts a temporary loopback server on an unused port for the browser checks. It never builds into `dist/`, depends on or modifies the public server. Checks cover responsive layout, twenty-note circulation, pause/reduced motion, scene staging geometry, tiled-GEMM source and phases, versioned runtime loading, all nine navigation entries, Encoding connections, reverse reconstruction and a full native-autoplay traversal.

For narrower checks, run `npm test`, or build and preview (`npm run build && npm run preview`) and then `npm run test:layout`, `test:notes`, `test:staging` or `test:journey`. Browser checks default to the local preview at `http://127.0.0.1:4174`; pass `-- --url <site>` to check another server.

## Source map

- `index.html` — semantic shell, static scene markup and the displayed CUDA source.
- `assets/fonts/` — self-hosted Newsreader, Pretendard and IBM Plex Mono subsets with their OFL licences; rebuilt from pinned npm packages by `scripts/build_fonts.py` when the site's text gains characters (`npm test` checks coverage).
- `src/main.js` — boot and the render loop: scene opacity, per-scene rendering, carrier, handoffs and chapter state.
- `src/progress.js` — semantic timing, Machine cuts, scene fades and the invertible physical-scroll map. `src/chapters.js` — the nine navigation chapters over it.
- `src/scenes/` — one module per semantic stage (`machine/` holds its five sections). Each owns its DOM, its pure staging functions and its measured carrier frames.
- `src/carrier.js`, `src/frames.js` — the shared carrier and frame geometry. `src/scene-handoffs.js` — the two matched-outline transitions (Kernel → Encoding, Review → Society).
- `src/playback.js` — idle autoplay, Pause/Resume and input/lifecycle handling. `src/notes.js`, `src/card-cycle.js`, `src/sources.js` — the floating source notes, their circulation, and the note pools and titles built from the dataset. `src/research-areas.js` — the research areas and each scene's area label.
- `src/transcript.js` — the accessible reading order and sources. `src/theme.js`, `src/theme-toggle.js` — theme. `src/styles.css` — all styles, ordered tokens → chrome → scenes → notes → transcript → responsive.
- `content/prototype-content.json` — public source/claim dataset; generated reproducibly by `scripts/generate_prototype_content.py`.
- `content/schema.json` — its validation schema; not a public runtime dependency.
- `examples/` — the tiled CUDA kernel and its line/phase metadata.
- `scripts/` and `tests/` — generation, export and verification; browser checks share `scripts/browser_checks.py`.
- [CURRENT_DESIGN.md](CURRENT_DESIGN.md) — accepted design and change boundaries.
- [SCENARIO.md](SCENARIO.md) — readable sequence and behavior.
- [research/technical-evidence.md](research/technical-evidence.md) — factual scope and references.

The notes cite the dataset's own sources; no member, paper or result records exist yet, and none are implied. The drawings are simplified reference views from separate sources, not one literal request trace or a benchmark. The NVIDIA CUDA excerpt retains its [BSD notice](research/vendor-notices/NVIDIA-cuda-samples-BSD-3-Clause.txt).
