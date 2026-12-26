---
kind: plan
status: living
updated: 2026-08-06
---
# 0.2.0-P1d - Video Playback Lifecycle Pilot

## Decision

Migrate only `freight-reel` as the first media lifecycle consumer.

`ReelSlide` is the smallest current surface that exercises native media
playback and browser policy in one element: a bundled 20-second H.264/AAC MP4,
muted inline autoplay, an explicit play/pause control, user-initiated unmute,
looping, reduced-motion behavior, and rejected `play()` promises.

P1d owns playback and audible-output lifecycle. It deliberately retains the
mounted video element, source, current time, and browser buffer while the
canvas copy is covered. Decoder eviction, source detachment, and cross-scene
playback synchronization are not part of this pilot.

This is a review artifact, not an implementation kickoff. It must be
integrated and explicitly approved before execution. P1d authorizes neither an
audio migration nor any other media work.

## Repository Evidence and Pilot Selection

### Evidence

The production media census finds two native playback surfaces, both in
Freight.

| Candidate | Current behavior and evidence | Pilot decision |
| --- | --- | --- |
| `decks/freight/slides/ReelSlide.tsx` | One native `<video>` uses the bundled `reel.mp4`, `autoPlay`, `muted`, `loop`, `playsInline`, and `preload="auto"`. The control pauses or, from a click, unmutes and calls `play()` with rejection handling. A mount effect pauses for reduced motion. | Selected. It isolates native playback, autoplay policy, audible ownership, current-time continuity, and promise races without manual decoding. |
| `decks/freight/slides/ChimeSlide.tsx` | One native `<audio>` is user-triggered, but the slide also fetches the WAV, chooses OfflineAudioContext or AudioContext, decodes samples, derives a waveform, tracks a CSS playhead, and closes an online context. | Deferred. It combines playback lifecycle with async decode cancellation, decoded state, Web Audio ownership, waveform state, and restart-from-zero semantics. |

The committed video is not a placeholder: `cargo.ts` declares H.264 + AAC,
640×400, 20 seconds, and the asset provenance documents its generation. A
read-only `ffprobe` census confirms a 640×400 H.264 stream at 24 fps and a mono
44.1 kHz AAC track in a 20-second MP4.

Existing shape, export, transcode, format, and cargo tests prove registration
and packaging, but there is no focused `ReelSlide` playback test. P1d adds that
missing lifecycle evidence without changing the asset or export path.

### Inference

Video is the narrower first media class because the browser owns its decode
pipeline and timeline. It still forces the lifecycle plan to settle the hard
product boundary: muted autoplay may be attempted automatically, audible
playback requires a user gesture, inactive copies must be silent, and retained
scene copies need an explicit resume policy.

If this cannot be achieved inside `ReelSlide` with the existing P1a signal,
stop. Do not answer the failure with generic media infrastructure.

## Scope

P1d will:

1. Read `useSlideLifecycle()` in `ReelSlide`.
2. Make only the lifecycle-active Reel copy eligible to call `play()` or emit
   audio.
3. Pause on lifecycle deactivation and unmount, preserving the retained
   element's `currentTime`, mute property, and scene-local playback intent.
4. Replace unconditional declarative autoplay with a controlled muted
   autoplay attempt that never starts an inactive copy and whose promise can
   be observed and rejected safely.
5. Resume automatically only when the retained intent remains
   autoplay-eligible and muted. Previously audible playback requires a fresh
   user gesture after a lifecycle pause.
6. Preserve a user pause across cover/uncover.
7. Preserve the current reduced-motion default: no automatic playback, while
   the fenced button may still start playback from a user gesture.
8. Handle delayed play promises, native play/pause/error events, and media
   load failure without stale UI or an audio leak.
9. Add focused automated tests and addressed Chromium evidence against the
   real Freight reel.

### Expected implementation surface

- `decks/freight/slides/ReelSlide.tsx`
- new `decks/freight/slides/ReelSlide.test.tsx`

No CSS, asset, cargo, readout, export, host, or lifecycle change is expected.
If another production file is required, stop and revise this plan before
proceeding.

## Non-goals

P1d does not:

- migrate `ChimeSlide`, GIF playback, still images, or any unrelated slide;
- modify Websites or the Websites demo deck;
- introduce a media hook, controller, registry, command bus, preload manager,
  shared playback store, or persistence schema;
- change `slideLifecycle.tsx`, scenes, renderers, layout, focus, or
  accessibility ownership established by P1a;
- add offscreen culling, viewport culling, intersection observation, or a
  one-live-instance proxy;
- synchronize `currentTime`, mute, playing state, or user intent between
  canvas and presentation copies;
- detach or replace `src`, call `load()` to evict buffers, force decoder
  release, or alter `preload="auto"`;
- change the MP4, codecs, export substitution, cargo weights, transcode
  settings, loop behavior, wire readout, visual treatment, or control gesture
  fence;
- add a poster, alternate source, custom controls, volume UI, seeking UI,
  captions, or a bespoke error panel;
- add a document-visibility policy or override browser background-media
  behavior;
- persist playback position across unmount, reload, navigation, or exported
  artifact sessions;
- plan or implement audio decode, waveform, AudioContext, or chime behavior.

## Behavioral Contract

### State and resource ownership

| Item | Category and owner | Lifecycle behavior |
| --- | --- | --- |
| Native video element and attached source | Scene-local retained resource | Canvas copy stays mounted while covered; presentation owns a separate element. Source and buffered data remain attached. |
| `currentTime` | Scene-local native state | Preserved on lifecycle pause for the same retained element; starts independently for a new presentation copy; discarded on unmount. |
| Mute property | Scene-local native state | New copies begin muted. A user may unmute the active copy. It is never copied to the other scene. |
| Playback intent | Scene-local component ref | Distinguishes muted-autoplay, user-playing, user-paused, gesture-required, and failed states without a store. |
| `playing` and failure UI state | Scene-local React state | Driven by guarded native events and play-promise outcomes; retained while the component remains mounted. |
| Media clock, frame advancement, decoder playback, and audio output | Disposable active-owner work | Must be stopped with `pause()` whenever inactive or unmounted. |
| Pending `play()` attempt | Disposable active-owner async work | Cannot be cancelled by the platform, so it is invalidated by an attempt token; a late success/event while inactive is immediately paused and ignored. |
| Browser buffer and decoder allocation | Browser-owned retained implementation detail | Not claimed as released by P1d; source detachment is deferred. |
| Cargo size/transcode readout | Existing metadata effect | Unchanged and outside the playback pilot; P1d neither gates nor generalizes it. |

There is no shared Reel playback state. The active-owner invariant is about
playback and audible output, not about retaining only one loaded `<video>`.

### Playback intent states

Use a small component-local intent ref; it need not become a reusable type.

- **Muted autoplay:** the initial non-reduced state. Active setup may call
  `play()` only while the element is muted.
- **User playing:** an active control click synchronously unmutes and calls
  `play()`. This records audible user intent for the current active interval.
- **User paused:** a control click pauses and prevents automatic resume.
- **Gesture required:** lifecycle deactivation interrupted user-playing audio.
  The time and mute state remain, but reactivation does not call `play()`;
  the user must click again.
- **Failed:** a native media error disables playback attempts for that scene
  instance. An ordinary rejected `play()` is not a fatal media error; it
  settles to user-paused so the control can retry.

The visible control derives from actual guarded playback state, not from an
optimistic initial `playing: true`. Autoplay rejection must therefore render
“Roll reel,” not “Pause reel.”

### Initial active setup and autoplay

For an active, non-reduced instance:

1. The video starts muted and inline with the existing loop and preload
   settings.
2. The component makes one controlled `play()` attempt after mount.
3. Because it is muted, this follows ordinary browser autoplay policy without
   fabricating a user gesture.
4. `onPlay` confirms the playing UI. Rejection leaves the video paused, clears
   automatic intent, and exposes the normal retry control.

For an inactive initial mount, including the canvas copy under addressed
presentation boot, no autoplay attribute or effect may start playback. For a
reduced-motion initial mount, no autoplay attempt occurs even when active.

The user button remains the only path to unmuted playback. Its call to
`play()` occurs synchronously inside the click handler before any await, so the
browser can associate it with the gesture.

### Active to inactive

On lifecycle deactivation:

1. Invalidate the current play-attempt token.
2. If user-playing, change retained intent to gesture-required. If muted
   autoplay is playing, retain muted-autoplay intent. Preserve user-paused and
   failed states.
3. Call `pause()` unconditionally and settle `playing` false.
4. Leave `currentTime`, muted, source, preload, and buffer untouched.

If a pending `play()` later resolves or a native `play` event arrives while
inactive, pause again and do not restore playing UI. Cleanup is idempotent
under StrictMode and unmount.

### Inactive to active

On reactivation:

- muted-autoplay intent may call `play()` again while muted and resume from the
  retained `currentTime`;
- gesture-required does not call `play()` and shows “Roll reel” until a fresh
  user click;
- user-paused and failed remain paused;
- a rejected muted resume settles to user-paused and remains retryable;
- no state is imported from the presentation copy that just unmounted.

This conservative audible-resume default is reversible and browser-safe: a
scene transition never creates unmuted autoplay.

### Scene transition examples

#### Canvas to presentation

The canvas video pauses at its current time. If it was audible, its retained
state becomes gesture-required. The new presentation element starts at its own
initial time and may attempt muted autoplay. At no settled point may both
elements play or emit audio.

#### Presentation to canvas

The presentation video pauses before unmount. The retained canvas element
reactivates at its own time. Muted autoplay may resume; formerly audible
playback waits for a new canvas control click.

#### Presentation slide change

The outgoing Reel pauses during keyed presentation cleanup. Its element and
scene-local state are discarded. No playback state follows to another slide.

#### Addressed presentation boot

The canvas Reel copy mounts inactive and stays paused at its initial time. The
presentation copy is the only muted autoplay candidate.

### Reduced motion and document visibility

Reduced motion is sampled with the existing mount-time policy. It disables
automatic playback but not the explicit play control. P1d adds no live media
query listener.

`document.hidden` is not a Shuttle lifecycle transition. While a Reel instance
is active, the browser retains its native background playback policy. P1d
neither forces hidden-tab playback nor adds another listener. The lifecycle
contract still guarantees that a covered or unmounted scene is paused.

### Error and fallback behavior

- A rejected autoplay, resume, or user `play()` promise is recoverable: no
  unhandled rejection, no optimistic playing label, and the button remains
  available for another user attempt.
- A native media `error` event is fatal for that scene instance: invalidate
  attempts, pause, mark failed, disable the existing control, and relabel it
  “Video unavailable.”
- The existing Freight header, projector shell, cargo readout, wire label, and
  provenance note remain visible when video playback is unavailable.
- P1d adds no alternate asset, network fallback, retry loop, or persistence.

## Implementation Plan

### Phase 1 - Build a controlled native-media harness

Create `ReelSlide.test.tsx` with:

- an explicit `SlideLifecycleProvider` wrapper;
- instrumented `HTMLMediaElement.play()` and `pause()` behavior per element;
- controllable play promises, including late resolve/reject;
- controllable `paused`, `currentTime`, `muted`, and native play/pause/error
  events;
- a reduced-motion `matchMedia` fixture;
- a stubbed packed readout so playback tests do not invoke export services.

First characterize the current active control, mute, loop, inline, preload,
and reduced-motion behavior. Then add lifecycle and browser-policy assertions
that fail against the current unconditional autoplay model.

Checkpoint: the harness can prove call order, element identity, current-time
retention, audible overlap, promise races, and UI state without relying on
jsdom’s unimplemented media engine.

### Phase 2 - Apply lifecycle ownership locally

In `ReelSlide.tsx`:

1. Read lifecycle state at the component boundary.
2. Replace optimistic initial playing state with event-confirmed state.
3. Add the scene-local playback-intent ref and play-attempt token.
4. Centralize a local play attempt that guards lifecycle, failure, mute policy,
   promise settlement, and late completion.
5. Make lifecycle setup attempt only allowed muted autoplay.
6. Make cleanup invalidate, classify intent, pause, and preserve current time.
7. Guard native event handlers and the existing fenced control against an
   inactive owner.
8. Keep source, preload, loop, inline playback, cargo readout, and visual
   markup otherwise unchanged.

Do not extract a generic hook during the pilot.

Checkpoint: active → inactive → active has no playback overlap, preserves the
same element’s time, resumes only muted autoplay, and requires a gesture for
previously audible playback.

### Phase 3 - Automated proof

The focused test file must prove:

- an initial active non-reduced copy attempts muted playback once and updates
  its label only after `play`;
- initial inactive and active reduced-motion copies make no autoplay attempt;
- autoplay rejection settles paused with no unhandled rejection and a usable
  retry control;
- the play button synchronously unmutes and calls `play()` only while active;
- user pause survives cover/uncover;
- muted autoplay pauses on cover and resumes from the same `currentTime` on
  reactivation;
- audible user playback pauses on cover, retains time, and requires a new
  click after reactivation;
- canvas and presentation copies keep independent element, time, mute, and
  intent state, with no simultaneous playback;
- a late play success or `play` event after deactivation is ignored and paused;
- native error disables further automatic attempts while leaving the Freight
  shell and readout rendered;
- StrictMode leaves one settled owner, produces no stale playing UI, and
  pauses on final unmount;
- an unmanaged direct render remains active-compatible.

Run the focused test during iteration, then from `webapp/` run:

```sh
npm run gate
```

Checkpoint: the focused tests and full gate pass with only the planned
production component changed.

### Phase 4 - Addressed browser evidence

Use a fresh development server confirmed to serve the implementation checkout.
Validate the real bundled asset in the presentation scene first:

1. Open `?view=presentation&slide=freight-reel` and confirm
   `window.__shuttle.census()` reports presentation ownership.
2. Confirm the inactive canvas Reel is paused at its initial time and the
   presentation Reel is the only muted autoplay candidate.
3. Confirm the active element reports the real asset’s metadata: 20-second
   duration, 640×400 native video, usable ready state, loop, inline playback,
   and muted initial state.
4. Prove decode with seeks to two separated timestamps and `drawImage` pixel
   variance in one async browser probe; do not wait for hidden-pane playback
   time to advance.
5. Start on `?slide=freight-reel`, set or seek the canvas Reel to a known time,
   use the real control to establish user playback, then present the card.
6. Confirm the retained canvas element is paused at the same time, the new
   presentation element is independent and muted, and there is no simultaneous
   audible owner.
7. Exit presentation. Confirm the canvas remains paused with its retained time
   because audible resume needs a gesture, then use the real button to resume
   from that point.
8. Repeat with an explicit user pause and confirm it remains paused after the
   round trip.

The Browser pane backgrounds tabs and freezes media progression. Judge
`paused`, `muted`, `currentTime`, metadata, seek completion, decoded pixel
variance, DOM identity, and native events in self-contained probes; do not use
wall-clock advancement as evidence. No automated assertion should require
audible output.

Checkpoint: the real MP4 decodes, scene transfers never overlap playback, and
current-time plus gesture policy match the contract.

## Acceptance Criteria

P1d is done only when:

- `ReelSlide` consumes the existing `useSlideLifecycle()` contract with no P1a
  or host change;
- inactive and unmounted Reel copies are paused and cannot be revived by a
  stale promise or native event;
- initial autoplay is controlled, muted, non-reduced, active-only, and safely
  rejected;
- only a user click can start unmuted playback;
- user pause persists across lifecycle transitions;
- muted autoplay may resume from retained time, while previously audible
  playback requires a fresh gesture;
- canvas and presentation retain independent element, time, mute, intent, and
  failure state with at most one playing or audible owner;
- currentTime, source, preload, and browser buffer remain retained for a
  covered canvas copy, with no claim of decoder eviction;
- reduced-motion, loop, inline playback, bundled-source/export behavior,
  gesture fencing, cargo readout, and visuals remain intact;
- autoplay rejection and native error leave truthful, non-crashing UI;
- focused tests cover autoplay, user gesture, pause/resume, current time,
  owner transfer, late promises/events, reduced motion, error, StrictMode, and
  unmanaged rendering;
- `npm run gate` and the addressed presentation-first browser checks pass;
- the production diff is limited to `ReelSlide.tsx`, with only its colocated
  test added;
- no Websites, audio, asset, persistence, other slide, lifecycle primitive,
  host, renderer, culling, store, or generic media-infrastructure change is
  present.

## Risks and Deferred Decisions

- **Browser policy varies.** Muted autoplay is usually allowed but never
  guaranteed; rejection must remain an ordinary paused state.
- **Audible resume is conservative.** Requiring a fresh gesture after a scene
  transition avoids unmuted autoplay and cross-browser activation assumptions,
  but it is a product choice that browser evidence must confirm feels coherent.
- **Buffers remain retained.** Pausing stops clock and audio output but does
  not prove decoder or memory release. Source detachment plus seek restoration
  would be a separate expansion.
- **Pending play is not cancelable.** Token invalidation and guarded events
  must close the race without relying on promise cancellation.
- **Native event order differs.** Tests should assert settled behavior and no
  overlap, not brittle aggregate event counts.
- **Background tabs are browser-owned.** P1d does not settle a global
  visibility policy.
- **The Reel contains audio.** Muted versus unmuted state is part of ownership;
  “video-only” must not be interpreted as visual frames without an audio track.
- **Packed readout work remains duplicated.** That metadata path is outside
  playback scope and must not become a reason to introduce a generic effect
  manager here.
- **Audio is materially different.** Chime adds decode cancellation, Web Audio
  context closure, waveform state, and restart-from-zero behavior that this
  pilot does not decide.

## Stop/Go Gate Before Audio Planning

Proceed to a separate Chime/audio lifecycle planning artifact only if:

- Reel migrated with `isActive` alone and no host, renderer, store, persistence,
  culling, or media-infrastructure expansion;
- controlled tests and Chromium evidence show no simultaneous playing or
  audible owner during canvas/presentation transfer;
- current-time retention and the muted-versus-audible resume policy behave as
  specified;
- autoplay rejection, late promise/event races, reduced motion, error, and
  StrictMode are deterministic and leak-free;
- retaining the inactive element’s source and buffer is acceptable for this
  bounded dual-instance contract;
- the real bundled MP4 decodes and the full gate is green.

Stop and return to media lifecycle design if pause does not reliably stop
audio, a stale attempt can restart an inactive element, the product requires
automatic unmuted resume, browser behavior makes scene-local time incoherent,
memory evidence requires source detachment/decoder eviction, or implementation
needs a shared controller or host change.

A green gate authorizes planning—not implementation—of a separately bounded
audio pilot. That plan must independently decide async fetch/decode ownership,
OfflineAudioContext versus AudioContext cleanup, decoded waveform continuity,
restart/seek semantics, and user-gesture-only playback. P1d does not direct
Maker to begin either pilot.
