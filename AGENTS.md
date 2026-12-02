# Project guide

## Read first

- `README.md`: commands and source map.
- `CURRENT_DESIGN.md`: accepted visual direction and change boundaries.
- `SCENARIO.md`: readable sequence; semantic IDs and continuity.
- `DEPLOYMENT.md`: canonical serving paths.
- `research/technical-evidence.md` and `content/schema.json` when changing technical content or data.

## Working contract

- Keep the original grayscale site with the user-selected newer Network, Data center, GPU and Kernel drawings (see `CURRENT_DESIGN.md`), nine navigation chapters over seven semantic stages, the 42-second journey and 18-second Machine subtotal unless the user changes them.
- Native scroll owns narrative state. Keep direct entry, reverse traversal, idle recovery, Pause/Resume, keyboard/focus, viewport and reduced-motion behavior coherent.
- Randomness belongs only to optional note selection/paths. Do not randomize the technical scene clock or carrier geometry.
- Preserve the user-approved floating-note direction and the Encoding-to-Attention six-position correspondence.
- New creative directions need rendered visual approval before formal tests. Fix concrete implementation defects without substituting a new aesthetic.
- Do not invent people, work, affiliations, results or source claims. Floating notes cite only the dataset's own source records. Preserve the NVIDIA notice and exact source-record IDs.

## Verification and Git

Use topic branches for changes. Before main integration, review the diff for unnecessary complexity, run `npm run verify`, inspect affected rendered states, and reconcile any review findings against the exact candidate. Do not change implementation merely to satisfy obsolete source-text assertions; update checks to the approved observable contract.

Stage intended source only. Do not commit `dist/`, environments, caches, private chat/history, raw QA output, obsolete implementation copies or recovery archives. Keep one canonical main worktree after maintainer-requested cleanup. Publishing requires user authority; do not change remote visibility, unrelated services or credentials as a side effect.
