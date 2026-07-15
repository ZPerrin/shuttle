---
kind: roadmap
status: living
updated: 2026-07-15
---

## Now

- Cohesion pass, continued: the vocabulary has crystallized (canvas / viewport / scene / deck / slide — see taxonomy.md) and the code sweep landed; what remains is the structural read-through, module cluster by module cluster, judging each against the taxonomy and the prose-quality bar (soundings: sound / drift / smell). Clusters still unsounded: `src/App.tsx` (the canvas scene has no body yet — the named extraction), `src/app` (chrome, commands, canvas model), `src/canvas` and `src/renderers` details.
- Produce real slides and ship them: `N` mints an empty slide, an agent authors its content in code, `npm run export <deck>` emits the shareable single-file artifact. Seven checked-in examples now carry the proof from narrative and visual play through interaction and evidence-rich service explanation (deep-time, clockwork, springs, spectra, payload, instrument, service-overview). Binary assets are answered: deck builds inline imported images/audio as data URIs (`assetsInlineLimit`), proven self-contained by the payload and service-overview decks. Still open: video assets (same mechanism, heavier budget).


## Ideas
- Experiment — worktree-aware preview servers: the harness Browser pane resolves `.claude/launch.json` from the session launch directory (main checkout), never the active worktree, so worktree sessions need bridge entries today. Trial a warp/weave hook pair: warp appends a per-slug entry (`name: dev-<slug>`, `cwd: .claude/worktrees/<slug>`, unique or auto port) to the main launch.json; weave prunes any entry whose `cwd` no longer exists (self-healing, covers crashed sessions). `cwd` is a documented launch.json field; the launch-dir resolution behavior is observed but undocumented — revisit if the harness ever grows native worktree preview support.
- An Excalidraw authoring surface on the app side of the presentation-purity seam: embed `@excalidraw/excalidraw` (MIT, React 17–19 peer deps) as a dev-only summon surface for sketching boxes/arrows/labels; persist drawings as committed per-slide JSON sidecars through a sibling of the `deckLayoutDevPlugin` writeback endpoint; the agent reads the drawing JSON as a spec and authors the real slide in code (service-overview is the target register). The editor never ships in any artifact — it is app tooling, the drawing is a spec, only the authored slide is content. Same pointer-event fencing the deck contract already prescribes for interactive slides.
- Zoom-aware content LOD, keyed off raw zoom level if it ever earns its place — today buried stacked slides skip React content entirely while every visible slide renders its full live component at all scales.
- A reusable slide/style library decks can opt into: slide factories, layout helpers, and shared visual components (headline treatments, chart frames) that keep the one-line common case without capping expressiveness. The `definitions.map(...)` sugar the shipped decks share is the embryo.
- The canvas scene leads with the alphabetically-first deck folder; `DEFAULT_DECK_ID` governs only the `?deck=` fallback and export default. Decide whether the default deck should lead the canvas scene (surfaced when demo's name stopped hiding the seam).
- Presenter controls that expose slide route, viewport, progress, and live edit hooks without crowding the canvas scene. The numbered ribbon and presenter rail were tried and retired; the chain graph is the current answer to route visibility.
- Playwright as an agent-facing validation surface: a real browser the agent drives deterministically — screenshots as shared, quickly interpretable evidence, scripted user gestures (drag a slide between two others, reorder, refresh, arrow through the route) as repeatable access patterns. Could displace much of the jsdom/Vitest weight where those tests simulate what a browser would just do, and give operator and agent one fast design language for "show me it works." The in-page probe pattern now in AGENTS.md is the seed; the in-app Browser pane's limits (frozen rAF and CSS animations, dev-only StrictMode behavior) are the motivation.
- Capture export paths — image, PDF, video — if the live artifact earns them.
- Search-driven cross-deck workflows that can clone or reference slides into new compositions without erasing their source-deck identity.
