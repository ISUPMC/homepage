# Technical sequence

This is the readable version of the society website's journey: one question, followed from the moment it is typed to a reviewed answer. Each step is drawn from its own sources, so together the steps do not describe one deployed system or one literal request trace.

## Scroll model

Native document scroll sets the state of every drawing. Autoplay advances that same scroll after a 1.1-second hold at the start; any manual input takes over, and autoplay resumes after two idle seconds. Pause stays paused until resumed. Scrolling back rebuilds the same state. With reduced motion, each chapter is shown settled, without automatic travel or note drift.

The seven semantic stages keep their 42-second timing. Navigation names nine chapters, three of them inside Machine. Direct navigation lands just after a chapter's drawing has faded in; it does not start a second clock. A paused reader who picks Question lands on the typed question. A resize or rotation keeps the reader's place in the story.

## Seven-beat storyboard

### 1. Question (`intent`)

Someone types a question: what limits how fast a model runs on one GPU? As it is typed, its parts are named (the question, its scope, sending it), and the caret then settles onto the field's lower edge as it is sent. The question is an example.

### 2. Network (`transport`)

A sequence chart follows the request from the browser to a gateway and into a queue in front of the model server. It waits while earlier requests are sent on, then leaves the queue when the server has room and runs. Real deployments differ in how many intermediaries they use and how they schedule queued requests.

### 3. Machine (`machine`)

One continuous 18-second animation, in three chapters:

- **Data center:** a facility field of paired racks along an aisle, with the rack that holds the model server. Its outline carries into the first NVSwitch: an HGX H100 board links eight GPUs through four NVSwitch chips, and a separate NCCL AllReduce ring shows the GPUs combining their parts so every one ends with the same result.
- **GPU:** an MI300-style package with compute dies on I/O dies beside stacks of high-bandwidth memory. Its compute face fills the view and becomes a simplified datapath for a tiled matrix multiply: tiles of A and B are copied from global memory into shared memory, the block synchronises, multiply-add lanes accumulate, and results are written back after a bounds check.
- **Kernel:** a 39-line CUDA teaching kernel for C = A × B in FP32 with 16 × 16 thread blocks. Each block loads one tile of A and one of B into shared memory, waits until all its threads have loaded, multiplies and adds, waits again, and repeats along K before storing its tile of C. Edge tiles are zero-filled and the store is bounds-guarded. The steps follow the highlighted source line.

The racks, board, package and datapath are simplified, the rack lights and link flashes are decoration, and the kernel's speed is not measured.

### 4. Encoding (`representation`)

Text is split into short pieces, an image into square patches and audio into short windows. Each piece is multiplied by its input's projection matrix W and becomes a vector of numbers, one column of X; the drawing shows six of them, two per input, which become the six positions used by Attention. Image patches are the sourced example; the vector shades are drawn for explanation.

### 5. Attention (`attention`)

Each of the six positions compares its query with the keys of itself and the positions before it, and takes a weighted average of their values. Later positions are masked. The drawing shows which positions can be used, not how strongly.

### 6. Review (`action`)

The model's output stops at a review step, marked VERIFY, before anything uses it. A person responsible for the system decides whether it is used. A model's output does not act on its own.

### 7. Society (`collective`)

The society's research areas follow the same steps, from networks and systems to model theory and evaluation. No members, affiliations, projects or publications are listed yet, and none are implied.

## Handoff grammar

One carrier line crosses the journey. It is a reading aid, not one literal packet, wire or tensor. In each chapter it sits on something the drawing is about: the text caret and then the field's edge, each message as it is sent and the queue's bar while the request waits, the selected rack's edge, a guide under the NVLink topology, the package's front edge, each datapath block in turn, from Address to Output, the running source line, the position axis under the six vectors, the query scan, the output reaching the review boundary, and the empty Members record. Between chapters it draws into its head while the old scene is still visible, travels as a point while that scene drifts up and fades and the next rises in, and extends into its new place once the next scene is in view. It is drawn exactly where the scroll position puts it, so it moves with the drawings; its head fills in at each scene's key moment. Inside Data center the selected rack's outline becomes the first NVSwitch. Two chapter boundaries also carry a matched outline: the kernel listing's edge becomes the base of Encoding's inputs, and the review boundary becomes the member rail. The GPU's compute face becomes the datapath as the view zooms in. Chapter names inside Machine do not change its timing.

## Responsive and reduced-motion rules

Each scene is drawn inside the stage frame, with its research area named in the corner. Notes, the research-area label and the chapter list never cover the Network and Machine drawings at any size. On small screens the chapter list becomes a numbered row at the bottom that names the current chapter. Tall screens draw Attention and Review transposed, with the six positions as columns, and a phone on its side moves the note and the area label into a right-hand column. The kernel listing follows the active line at every width; with reduced motion it can be scrolled by hand. The listing's header links to the complete `.cu` file. Everything on the page is also available in the text version below it and in the reading page without JavaScript.

Notes show the current chapter's source documents, a few at a time in the strip at the top of the stage. Their order and gentle drift are independent of the narrative; Pause, reduced motion, blocking interaction and hidden tabs stop them.

## Sources

The machine-readable claims and references are in [the public dataset](content/prototype-content.json). The short factual boundary is in [the technical evidence ledger](research/technical-evidence.md). The tiled kernel follows NVIDIA's shared-memory guidance; the earlier CUDA sample excerpt keeps its [NVIDIA BSD notice](research/vendor-notices/NVIDIA-cuda-samples-BSD-3-Clause.txt).
