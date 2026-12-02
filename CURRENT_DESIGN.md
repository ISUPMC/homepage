# Accepted design

## Core

Jihoon named these two on 2026-11-30 as what a redesign for attractiveness keeps. The sequence, timing, interaction and truth sections below spell out the flow; the rest of this file describes the present rendering of the look and may change, after rendered approval.

### Paper and clips (the look)

- **One sheet.** The page is a single warm off-white sheet (warm charcoal in dark mode) with near-black ink and a few grays. One slate signal colour marks only what is live at that moment: the current query row, loading tiles, a flashing link.
- **Drawn, not rendered.** Every scene is a flat ink drawing inside one framed plate: hairline outlines, boxes, grids, hatching for what is masked, gray fills for values. No gradients, glow, photographs or 3D; the racks and the package are line drawings in perspective. The kernel listing is the one inverted block.
- **Clipped sources.** The documents a scene rests on appear as small slips of paper, slightly rotated, a few at a time in the top strip, each naming a real publisher and title. They belong to the scene they support, not to the story's clock.
- **Type by role.** A tight serif for the human parts (the typed question, the reading page), a plain sans for labels inside drawings, small uppercase mono for the chrome (wordmark, chapter list, counters, axes, research areas). Drawings carry short labels, never sentences.
- **Blank where nothing is known.** The Members table with 0 records, the unticked "person" box and the empty "use" slot are forms left unfilled. Drawings explain; they are not measurements.

### Storyline (the flow)

- **One question, followed.** Someone types "What limits how fast a model runs on one GPU?" and the page follows it until a person reviews the answer: Question → Network → Data center → GPU → Kernel → Encoding → Attention → Review → Society.
- **Down, then back up.** The first half descends in scale: a person, a network, a building, a rack, a board, a chip package, a datapath, one source line. The second half climbs in meaning: vectors, attention, an output, the person who decides, the society that studies each step. Each scene shows its research area, so the story is also the society's map.
- **Scroll is the clock.** Native scroll position sets the state of every drawing; autoplay only scrolls. Any position can be entered directly, reversed or paused and shows the same frame.
- **One line carries it.** A single ink line with a square head runs through every scene, resting on what that scene is about (the caret, a message, a rack edge, a source line, the position axis, the review boundary, the Members record); its head fills at the scene's key moment.
- **One act per scene, in order.** Text is typed; a request waits its turn; links flash; tiles fill; a source line runs; pieces become vectors; a query scans its prefix; an output stops at a boundary.
- **Things carry over.** The question's words become Encoding's text pieces; Encoding's six vectors are Attention's six positions; Attention's output Z is what stops at Review; the selected rack becomes the first switch and the package face becomes the datapath. A shape that carries over keeps its outline; otherwise scenes fade.
- **It ends at a person.** The output does not act; it stops at VERIFY. The last scene is the society, with nothing invented.

## Original grayscale site with selected new drawings

On 2026-09-26 Jihoon reviewed two redesigns (`d19c317`, an "engineering plate" restyle, and `fef4bad`, which redrew every scene). Jihoon judged the overall design worse, liked the new GPU and Kernel drawings, and asked to restore the original grayscale site with new designs in some places. Jihoon chose what to carry over: the GPU and Kernel drawings, the Network and Data center drawings, plain wording with the new chapter names, and source notes that cite the dataset. This is the current design.

**Rendering, raised on 2026-11-30 at Jihoon's request (higher quality within the core, defects fixed, phones):**

- **Type is shipped, not borrowed.** Newsreader for the serif voice, Pretendard for drawing labels and Korean, IBM Plex Mono for the chrome, self-hosted as subsets (`assets/fonts/`, about 250 KB, built by `scripts/build_fonts.py`), so every device shows the same page. Matrix names (W, X, Q · K, V, Z) are serif italic. No label is smaller than 9px.
- **Paper.** A faint tiled grain lies under the sheet, the reading section and the slips. Icons are drawn (Pause, Resume, theme), not font symbols.
- **Clips.** Each source slip is opaque paper with a drawn paperclip on its top edge and hangs from the sheet's top edge; its publisher line and title are legible at every size. The research-area label sits inside the sheet's top-left corner.
- **Phones.** The bottom bar shows chapter numbers and names the current chapter. Tall screens draw Attention and Review transposed (the six positions are columns; Z moves down to a level boundary), Encoding on a taller plate, and Society in one column (title, areas, the empty record). A wrapped kernel statement hangs under its own indent. A phone on its side puts the slip and the area label in a right-hand column so the drawing keeps the sheet's height; its drawing labels stay small (limit).
- **Behaviour.** A resize or rotation keeps the reader's place; a phone's URL bar cannot move the story; the title link and a chapter pick release a held page; a paused pick of Question lands on the typed question; autoplay does not resume under a resting finger; the fabric drawing stays inside the shared box.

**Restored from the original site (`363ca2c`):** the whole Data center chapter (the facility field of paired racks with seeded indicator lights, the cable tray and aisle; the selected rack's outline carrying into NVSW0; GPU0–7 and NVSW0–3 with 32 flashing NVLink lines; the NCCL AllReduce ring), after Jihoon compared three redrawings with it and preferred the original. Also the grayscale palette and typography, the framed stage with the chapter list on the right (bottom row on small screens), the research-area label in each scene, floating notes in the top strip, and the Question (typed text with its caret committing to the field edge), Encoding, Attention (straight-line Q/K/V diagram from `eda151e`, causal masking), Review (output reaching a VERIFY boundary) and Society scenes. The rack → NVSW0, Kernel → Encoding and Review → Society matched-outline handoffs are kept.

**Carried over from `fef4bad`, drawn in the original grayscale (Data center tried and reverted):**

- **Network:** a message sequence chart (Browser → Gateway → Queue → Model server). The request waits while earlier requests leave, with a live count, then is sent and runs.
- **GPU:** an MI300-style package (compute dies on I/O dies beside HBM) whose compute face takes over the stage (the approved GPU-surface transition, Machine local `.525–.64`) and becomes a simplified tiled-GEMM datapath whose shared-memory tiles fill during the load.
- **Kernel:** the 39-line `tiled_matmul.cu` listing on a dark panel, a tile drawing of A, B and C, and five plain steps. Revised on 2026-09-27 at Jihoon's request to make the runtime part richer: every tile shows its 4 × 4 elements; the block's output tile outlines itself and shows its threads while the needed row of A and column of B light up; one tile of A and one of B load element by element in the signal colour, settle to ink at the sync, then glide along K with dashed streams into C while C's threads darken; at the store C inks in and the dashed matrix bounds flash. A signal-colour rule marks the listing's lines for the running phase, the running step's rule fills, and the loop's closing line holds while the loop repeats.
- **Attention, Review, Society (revised 2026-09-27 at Jihoon's request, in the same plate style):** Attention is a causal plate: a 6 × 6 query-against-key grid with later keys masked, the current query row lit over its prefix in the signal colour, used values ruled beside V, and the output row of Z; every usable position looks the same (which positions, not how strongly), and the carrier underlines the current row's prefix. Review carries Z to a responsibility boundary, where the carrier stops; past it are the VERIFY step with an unticked "person" box and a dashed, empty "use" slot. Society keeps its title and research areas; the Members record is an empty table (name · affiliation · work, "0 records") inside the drawing box, clear of the chapter list. Drawings carry short labels only (Jihoon: sentence captions such as "a person decides whether…" look bad); the Kernel steps read map block to C tile, load A and B tiles, sync threads, multiply-add along K, store in bounds. Full sentences stay in the transcript, reading page and screen-reader labels.
- The Network, Encoding, Attention, Review, GPU and Kernel drawings share one box inside the stage frame (`--draw-top/right/bottom/left`), below the note strip and clear of the chapter list at every size.
- **Plain wording:** chapter names Question, Network, Data center, GPU, Kernel, Encoding, Attention, Review, Society (chapter IDs unchanged); the question typed in the first scene is "What limits how fast a model runs on one GPU?", and Encoding's text pieces match it; transcript, reading page and dataset narratives are plain statements with "Sources" and "Limits".
- **Source notes:** the floating notes keep their original look and motion but show the scene's real source records (publisher and title) instead of placeholder cards; within Machine each appears during the section it supports. Titles are shown only where known (`src/sources.js`).

Removed with the drawings they were fitted to: the route network and queue, the hot/cold-aisle floor plan with its AllReduce table, a captioned rack-to-GPU zoom (too wordy), and the server-outline crossfade, the rack-skin arrival (`check_rack_arrival.py`), the GPU → package and datapath → listing outlines, and the Transport → Machine cross-dissolve. Those boundaries use the shared carrier and ordinary scene fades.

**The moving line (carrier), revised with Jihoon:** a 2px ink line with one start tick; its head is a 12px hollow square in a faint ring that fills at each scene's key moment (the scene's carrier emphasis). The line is drawn exactly on its scroll-derived frame every frame, so it moves with the drawings (an eased glide and an echo trail were tried and removed because they lagged the drawings). at every chapter boundary and Machine cut it draws into its head while the old view is still visible, the head travels while the old view fades out and the new one fades in, and the line extends into the new view once it is in full view (the Encoding axis draws out over about a second). Each motion is eased once, never twice, so moves start and settle gently instead of snapping through the middle; the datapath stages run at an even pace, and the kernel listing's highlight glides from statement to statement with the listing scrolling under it (emphasised statements hold a stronger highlight). Leaving scenes drift up 12px as they fade and arriving scenes rise 12px into place; all of this is a function of scroll. In Network the line follows only the chart (each message, the queue's bar while waiting, the model server's bar); in the datapath it moves to each stage's blocks as that stage lights up and holds there. Reduced motion shows each chapter's settled frame.

## Direction

Preserve recognizable geometry through a handoff; semantic relatedness alone is not a reason to turn a line into a dot or a circle into a rack. Do not force a connector between scenes that can finish and enter independently.

Keep the original restrained grayscale DOM/CSS/SVG composition. Preserve its light/dark palette, native-scroll behavior, technically meaningful carrier and member/research purpose. Do not restore the rejected redesigns or introduce a separate Spatial/Three.js treatment without new user direction.

Still in force from earlier approvals: floating notes with gentle rotation and varied bounded paths, a few at a time, circulating shuffled pools with retained notes keeping their paths (the twenty-note stress fixture is test-only); Encoding's two text pieces, two image patches and two audio windows forming six vectors that match the six Attention positions (redrawn on 2026-09-27 after Jihoon found the card-and-fan version AI-looking: one plate with six straight lanes, each piece passing through its input's projection grid W into one column of a bracketed matrix X above positions 01–06, the carrier on the position axis under X); and the GPU-surface transition.

## Sequence and timing

| Navigation chapter | Semantic stage | Authored time |
|---|---|---:|
| Question | intent | 3.8 s |
| Network | transport | 5.2 s |
| Data center | machine: facility/fabric | 7.2 s |
| GPU | machine: package/datapath | 6.84 s |
| Kernel | machine: CUDA | 3.96 s |
| Encoding | representation | 4.4 s |
| Attention | attention | 4.8 s |
| Review | action | 4.0 s |
| Society | collective | 1.8 s |

Total: 42 seconds. Machine subtotal: 18 seconds. `src/progress.js` owns semantic timing, the Machine section cuts and the invertible physical-scroll map; each scene module in `src/scenes/` derives its staging from that one clock. `src/chapters.js` owns wayfinding and readable direct-entry points; chapter names do not create another timeline or rename source-record identifiers.

## Interaction and truth

The page never intercepts wheel/touch direction or speed. Idle playback advances real document scroll, yields to interaction, resumes after the existing two-second idle interval, and stops at the end. Pause, reduced motion, blocking focus/details and hidden tabs stop automatic motion. Floating notes have a separate, non-narrative clock; they cannot advance the journey.

Technical claims and source IDs belong to the content dataset. Queue lengths, rack lights, link flashes, vector glyphs, encoder branches and the datapath are drawn for explanation, not measured traces, learned values or one real system. The kernel is a teaching example; its speed is not measured. Member and work records remain absent until real evidence and rights are supplied.

## Changes and acceptance

For creative changes, show the affected rendered proposal for visual approval before the formal test suite, as requested by Jihoon. Once approved, verify the affected contract and run the complete verification before main integration. Automated checks are not a substitute for visual acceptance.

Keep one active design and one canonical source tree. Git history provides ordinary rollback; private cleanup recovery belongs outside the repository, not in duplicate implementations, old worktrees or review-output folders.
