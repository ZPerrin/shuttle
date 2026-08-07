---
kind: plan
status: living
updated: 2026-08-07
---
# 0.2.0-P1e - Chime Audio Lifecycle Pilot

## Decision

Migrate only `freight-chime` as the first audio lifecycle consumer.

`ChimeSlide` is one logical slide with two distinct resource paths:

1. a user-triggered native `<audio>` element that plays the bundled chime; and
2. an analysis-only fetch and Web Audio decode that derives the SVG waveform.

P1e makes both paths lifecycle-aware without combining them. Playback/output
is always user-gesture-only and resets when ownership changes. Waveform
analysis runs only while active, releases what it can, and retains only derived
peaks and metadata after success.

This is a review artifact, not an implementation kickoff. It must be
integrated and explicitly approved before execution. P1e authorizes no other
audio work or broader lifecycle rollout.

## Repository Evidence

### Current Chime behavior

`decks/freight/slides/ChimeSlide.tsx` currently:

- fetches `chime.wav` on every mount;
- prefers `OfflineAudioContext.decodeAudioData()` and falls back to a newly
  constructed `AudioContext`;
- closes the online context after successful decode but not through every
  failure or lifecycle path;
- ignores late decode state after unmount through a boolean, but cannot abort
  fetch or decode;
- stores only downsampled peaks, duration, sample rate, and sample count—not
  the decoded `AudioBuffer`;
- calls native `audio.play()` only from the Ring button, resetting
  `currentTime` to zero first;
- uses native play/pause/ended events to drive a keyed CSS playhead;
- does not pause or reset when its canvas copy becomes inactive.

The committed asset is a real 16-bit mono PCM WAV. A read-only `ffprobe`
census confirms 44.1 kHz, 2.799977 seconds, 247,002 bytes. Existing waveform
tests prove downsampling and SVG path geometry; cargo/export tests prove the
asset pipeline. No focused Chime component lifecycle test exists.

### Platform boundary relevant to the plan

- `decodeAudioData()` is asynchronous and does not expose per-request
  cancellation.
- `OfflineAudioContext` performs no hardware output and has no public
  `close()` method. A decode already handed to it can only be ignored when it
  completes.
- The real-time `AudioContext` fallback is an expensive output-capable
  resource and does expose asynchronous `close()`.
- Native `<audio>.play()` can be rejected by browser policy; Chime already
  avoids autoplay by calling it only from a click.

### Selection inference

Chime is now the smallest remaining representative audio surface because P1d
has already proven native media ownership on Reel. Chime adds exactly the
unsettled cases: active-only fetch/decode, an uncloseable offline decode tail,
closeable online fallback, derived waveform continuity, and restart-only
one-shot playback.

If these cases require a shared decoder, generic media controller, host change,
or cross-scene store, stop and return to design.

## Scope

P1e will:

1. Read `useSlideLifecycle()` in `ChimeSlide`.
2. Start waveform fetch/decode only while active and only while no decoded or
   terminal decode result is already retained.
3. Abort the fetch on deactivation or unmount.
4. Ignore every late `arrayBuffer()` or `decodeAudioData()` result through an
   attempt token after ownership is lost.
5. Prefer the existing `OfflineAudioContext` path, acknowledging that an
   already-started decode cannot be closed or cancelled.
6. Close the `AudioContext` fallback exactly once on success, failure,
   deactivation, or unmount, with no unhandled close rejection.
7. Retain successful waveform peaks and metadata scene-locally across a
   covered canvas interval, without retaining the `AudioBuffer` or context.
8. Make native audio playback active-only, pause and reset it to zero on
   deactivation/unmount, and never resume automatically.
9. Preserve the Ring button as the only playback entry point and restart the
   chime plus playhead from zero on every click.
10. Add focused automated tests and addressed Chromium evidence against the
    real Freight chime.

### Expected implementation surface

- `decks/freight/slides/ChimeSlide.tsx`
- new `decks/freight/slides/ChimeSlide.test.tsx`

The existing pure `waveform.ts` and `waveform.test.ts` remain unchanged. No
CSS, asset, cargo, readout, export, host, or lifecycle change is expected. If
another production file is required, stop and revise this plan first.

## Non-goals

P1e does not:

- modify Reel, GIF, still, Plasma, DiagramSlide, another Freight slide, or any
  unrelated slide;
- modify Websites or the Websites demo deck;
- introduce a shared AudioContext, decoder cache, analysis worker, media hook,
  audio service, registry, controller, scheduler, or command bus;
- share waveform, decoded metadata, playback, mute, position, or error state
  between canvas and presentation copies;
- retain an `AudioBuffer` after peaks and metadata are derived;
- add autoplay, automatic resume, background ringing, volume, mute, seek,
  transport, captions, or new audio visualization controls;
- detach the native audio `src`, change `preload="auto"`, call `load()` for
  buffer eviction, or claim native decoder release;
- cache fetch/decode results in module, context, browser storage, service
  worker, or persistence;
- change the WAV, exported AAC substitution, asset generation, transcode
  settings, cargo weights, readout, waveform math, CSS duration, or visual
  design;
- gate or refactor `usePackedReadout` or `useCargoWeights`;
- add document-visibility policy, culling, renderer/proxy work, a generic
  store, or persistence;
- change P1a lifecycle, scene focus/accessibility, deck registration, or
  routing.

## Behavioral Contract

### State and resource categories

| Item | Category and owner | Lifecycle behavior |
| --- | --- | --- |
| Native `<audio>` element, source, and browser buffer | Scene-local retained resource | The canvas element remains mounted while covered; source and preload remain attached. Presentation owns a separate element. |
| Native playback position | Disposable one-shot state | Set to zero before every Ring and again on deactivation/unmount. Never transferred or resumed. |
| Actual playback and audio output | Disposable active-owner work | May begin only from an active user click; paused whenever inactive or unmounted. |
| Pending native `play()` promise | Disposable active-owner async work | Invalidated by a token when ownership ends; late success/events are paused and ignored. |
| `playing`, native-media failure, and sweep counter | Scene-local component state | `playing` clears on deactivation; failure and sweep counter may remain while mounted. |
| Analysis fetch and response body | Disposable active-owner async work | Fetch receives an AbortSignal and is aborted on cleanup; late body results are ignored. |
| OfflineAudioContext decode | Disposable active-owner attempt with an unavoidable tail | Created only by an active analysis attempt. It produces no output, cannot be closed, and any late result is ignored after deactivation. |
| AudioContext decode fallback | Disposable active-owner resource | Created only after active fetch; never resumed or connected for output; closed exactly once on every terminal path. |
| Decoded AudioBuffer | Temporary analysis value | Read once to derive peaks and metadata, then released; never stored in React state or shared. |
| Peaks, duration, sample rate, and sample count | Scene-local retained derived state | Retained across inactivity for that mounted copy; suppresses redundant re-decode on reactivation. |
| Decode failure | Scene-local terminal analysis state | Retained while mounted and does not disable native playback. Lifecycle abort is not recorded as failure. |
| Cargo size/transcode readout | Existing metadata effect | Unchanged and outside P1e. |

There is no shared Chime state. P1e guarantees one active output/analysis owner
per logical slide at settled commits; it does not guarantee one loaded native
audio buffer across the app.

### Waveform analysis setup

When active, and only when neither `decoded` nor `decodeFailed` is retained:

1. Verify `fetch` and at least one supported Web Audio context constructor.
   Missing capability settles the analysis status to “decode unavailable” but
   leaves native playback enabled.
2. Create a new AbortController and fetch `CHIME.url` with its signal.
3. Read the response into an ArrayBuffer while the attempt remains current.
4. Prefer a new minimal OfflineAudioContext and call `decodeAudioData()`.
5. If offline context is unavailable, create one AudioContext solely for
   decode. Do not call `resume()`, create output nodes, or connect destination.
6. Derive the existing 220 waveform peaks and metadata from channel zero.
7. Store only the derived `DecodedChime` object if the attempt is still active.
8. Release local references; close an online context through the shared local
   close-once helper.

Successful derived state is scene-local. A decoded canvas waveform remains
rendered while covered and does not refetch when reactivated. A new
presentation copy performs its own active analysis.

### Analysis cleanup and retry

On deactivation or unmount before analysis settles:

1. Invalidate the attempt token.
2. Abort fetch/body consumption.
3. Close an online AudioContext exactly once and handle its close promise.
4. Drop local references.
5. Do not mark an abort or stale completion as decode failure.

An OfflineAudioContext decode already running may finish after cleanup. It has
no output path and no public close operation; its result must be ignored and
must not update waveform state. If the same component later reactivates
without a retained result or terminal failure, it starts a fresh analysis.

An actual capability, fetch, body, or decode failure while the attempt is
current sets `decodeFailed`. That retained copy does not retry automatically on
future activation. A remount creates a fresh scene instance and may try again.

### User playback and restart rules

- Chime never autoplays and never calls `play()` from a mount, activation, or
  decode effect.
- Only the active Ring button may start playback.
- The click handler fences the host gesture, sets `currentTime = 0`, increments
  `sweep`, and calls `play()` synchronously before any await.
- Clicking “Ring again” while already playing restarts both native audio and
  the keyed CSS playhead from zero.
- `onPlay` may set `playing` only while lifecycle-active and while its attempt
  token is current.
- `onPause` and `onEnded` settle `playing` false. The next Ring still resets to
  zero.
- A rejected `play()` promise is recoverable: playing remains false and the
  button remains available for another user gesture.
- No playback intent survives lifecycle deactivation. Reactivation is silent
  until another click.

### Active to inactive

On lifecycle deactivation:

1. Invalidate native play and analysis attempts.
2. Abort/retire analysis resources as above unless derived or terminal state
   already ended the effect.
3. Call `audio.pause()` unconditionally.
4. Set `audio.currentTime = 0` when assignment is supported and settle
   `playing` false.
5. Remove the playhead by rendering the non-playing state.

If a native `play` event or promise completion arrives late, pause and reset
again. Cleanup is idempotent under StrictMode and unmount.

### Inactive to active

- Native playback remains stopped at zero; there is no automatic play call.
- Retained decoded waveform state renders immediately and starts no analysis.
- Retained decode failure continues to show the unavailable status while the
  Ring control remains enabled.
- A prior lifecycle-aborted analysis with no result starts a new active
  attempt.
- No state is imported from the presentation copy that just unmounted.

### Scene transition examples

#### Canvas to presentation

The canvas audio pauses and resets; an unfinished canvas analysis aborts or
becomes an ignored Offline decode tail. A completed canvas waveform remains
scene-local. The new presentation copy begins its own active waveform analysis
but stays silent until its Ring button is clicked.

#### Presentation to canvas

The presentation audio pauses/resets before unmount, and its unfinished
analysis retires. The canvas copy returns silent. It reuses retained peaks if
available; otherwise it retries a lifecycle-aborted analysis.

#### Presentation slide change

The outgoing Chime pauses/resets and retires analysis before its keyed subtree
unmounts. No waveform or playback state follows another slide.

#### Addressed presentation boot

The inactive canvas Chime starts neither analysis nor playback. The active
presentation copy may analyze immediately but cannot play without a user
gesture.

### Error and fallback behavior

- Missing Web Audio, fetch failure, body failure, or decode failure shows the
  existing “decode unavailable in this environment” waveform status.
- Analysis failure does not disable Ring; the browser may still play the
  native audio source.
- A rejected native `play()` is recoverable and leaves truthful non-playing
  UI with no playhead.
- A native audio `error` is fatal for playback in that scene instance: pause,
  reset, invalidate attempts, disable the existing control, and relabel it
  “Audio unavailable.” A successfully decoded waveform may remain visible.
- The Freight header, wave panel, cargo readout, and provenance note remain
  visible for every failure mode.
- P1e adds no alternate source, retry loop, network fallback, or persistence.

### Document visibility and reduced motion

Chime has no autoplay or continuous motion to gate at activation. Its CSS
already hides the playhead under reduced motion; explicit Ring remains
available and audio behavior is unchanged.

`document.hidden` is not a Shuttle lifecycle transition. P1e adds no visibility
listener and leaves active native audio to browser policy. A covered or
unmounted scene is still guaranteed to pause/reset.

## Implementation Plan

### Phase 1 - Build controlled audio and decode harnesses

Create `ChimeSlide.test.tsx` with:

- an explicit SlideLifecycleProvider wrapper;
- a stubbed packed readout;
- a fetch fixture that records AbortSignal, deferred response, and deferred
  ArrayBuffer completion;
- fake OfflineAudioContext and AudioContext constructors with deferred
  `decodeAudioData()`, AudioBuffer/channel data, and close accounting;
- instrumented native audio `play()`, `pause()`, `paused`, `currentTime`, and
  play/pause/ended/error events;
- controllable late promise resolution/rejection.

Keep all instrumentation test-local. Do not create a production or shared test
media abstraction.

Checkpoint: the harness distinguishes fetch abort, uncancellable Offline tail,
online close, derived-state retention, native output, reset position, and
scene ownership.

### Phase 2 - Apply lifecycle ownership locally

In `ChimeSlide.tsx`:

1. Read lifecycle state at the component boundary.
2. Add separate attempt tokens for waveform analysis and native playback.
3. Gate analysis on active plus unresolved/nonterminal derived state.
4. Add AbortController and a local idempotent online-context close helper.
5. Preserve the Offline-first and AudioContext-fallback order.
6. Store only derived peaks/metadata from a current attempt.
7. Guard Ring and native event callbacks by active ownership and media-failure
   state.
8. Add lifecycle cleanup that pauses, resets, clears playing, and retires
   analysis.
9. Keep waveform math, source, preload, CSS, cargo readout, and visual markup
   otherwise unchanged.

Do not extract a generic audio hook or decoder service.

Checkpoint: active → inactive → active has no playback/output overlap, no
stale waveform write, no live online context, and the declared retry behavior.

### Phase 3 - Automated proof

The focused component tests must prove:

- an initial inactive copy performs no analysis and no playback;
- an active unresolved copy fetches once with an AbortSignal and prefers
  OfflineAudioContext;
- successful decode renders the existing waveform and metadata, drops the
  AudioBuffer, and does not decode again after cover/uncover;
- deactivation during fetch aborts without showing decode failure, ignores a
  late result, and retries once on reactivation;
- deactivation during Offline decode ignores the uncancellable late result and
  retries on reactivation;
- the AudioContext fallback closes exactly once after success, failure,
  deactivation, and unmount, without calling resume or connecting output;
- missing capability and real decode failure show analysis-unavailable state
  while Ring remains enabled;
- an active Ring click resets to zero, calls play synchronously, and mounts the
  playhead only after native play;
- Ring again restarts both position and keyed playhead;
- deactivation/unmount pauses, resets, removes the playhead, and never resumes
  automatically;
- late native play promise/event completion cannot restart an inactive copy;
- play rejection remains retryable, while native media error disables only
  playback;
- canvas and presentation keep independent waveform/failure/sweep state with
  at most one output owner;
- StrictMode aborts/ignores trial analysis, closes every online context, and
  leaves one settled active attempt or retained result;
- an unmanaged direct render remains active-compatible.

Existing `waveform.test.ts` remains the authority for peak and path math. Run
the focused component test during iteration, then from `webapp/` run:

```sh
npm run gate
```

Checkpoint: focused lifecycle tests and the full gate pass with only the
planned production component changed.

### Phase 4 - Addressed browser evidence

Use a fresh development server confirmed to serve the implementation checkout.
Validate the real asset in presentation first:

1. Open `?view=presentation&slide=freight-chime` and confirm
   `window.__shuttle.census()` reports presentation ownership.
2. Confirm the inactive canvas copy is silent, has no playhead, and has not
   populated an analysis waveform; the active presentation copy performs the
   analysis.
3. Confirm the active copy renders a nonempty waveform path and reports the
   real asset near 2.80 seconds, 44,100 Hz, and the decoded sample count.
4. Confirm the native audio element reaches usable ready state and reports the
   same duration.
5. Use the real Ring button and verify native play state plus playhead presence;
   use Ring again and verify playback position/playhead restart from zero.
6. Start on `?slide=freight-chime`, let the canvas waveform finish, Ring once,
   then present the card. Confirm the retained canvas audio is paused at zero,
   its playhead is absent, and the presentation copy remains silent until its
   own button is clicked.
7. Exit presentation. Confirm the retained canvas waveform appears immediately
   without returning to decoding status, playback remains stopped, and the
   next Ring starts from zero. Automated tests own the no-redecode assertion.
8. Repeat a fast enter/exit while analysis is pending and confirm no stale
   waveform appears in an inactive or unmounted copy and no console rejection
   is emitted.

The Browser pane freezes media and CSS animation progression when backgrounded.
Use `readyState`, `duration`, `paused`, `currentTime`, waveform DOM, playhead DOM,
and self-contained native events. Do not require audible output or wall-clock
advancement as evidence.

Checkpoint: real decode and native playback work, lifecycle transfers are
silent, and waveform continuity follows the contract.

## Acceptance Criteria

P1e is done only when:

- `ChimeSlide` consumes the existing useSlideLifecycle contract with no P1a or
  host change;
- inactive copies start neither waveform analysis nor playback/output;
- fetch is abortable and every stale fetch/body/decode result is ignored;
- Offline decode tail work is bounded and explicitly non-output, with no claim
  of cancellation or close;
- every AudioContext fallback is closed exactly once on all terminal paths and
  is never resumed or connected for output;
- successful peaks/metadata remain scene-local across cover/uncover and no
  AudioBuffer or context is retained;
- analysis failure remains distinct from native playback failure;
- only an active user click may play audio, and every Ring restarts at zero;
- deactivation/unmount pauses, resets, removes playhead state, and never
  automatically resumes;
- late play promises/events cannot revive an inactive owner;
- canvas and presentation copies remain independent with at most one playback
  or output owner;
- source, preload, bundled/export behavior, waveform math, CSS, gesture fence,
  cargo readout, and visual composition remain intact;
- focused tests cover abort, Offline tail, online close, retained waveform,
  retry, playback restart, lifecycle transfer, failures, StrictMode, and
  unmanaged rendering;
- npm run gate and addressed presentation-first browser checks pass;
- the production diff is limited to ChimeSlide.tsx, with only its colocated
  test added;
- no Websites, generic audio infrastructure, persistence, other slide,
  lifecycle primitive, host, renderer, culling, proxy, or store change is
  present.

## Risks and Deferred Decisions

- **Offline decode cannot be cancelled.** A deactivated attempt may consume CPU
  until its decode thread finishes; P1e can only abort fetch and suppress the
  result.
- **Online context creation can touch audio hardware.** The fallback must close
  on every path and must never resume or connect output merely to draw a
  waveform.
- **Rapid scene churn can repeat analysis.** An aborted/ignored attempt retries
  on reactivation; P1e accepts bounded duplicate work rather than adding a
  shared cache.
- **Native preload remains retained.** Pausing/resetting proves output
  ownership, not browser buffer or decoder eviction.
- **Playback and analysis failures differ.** The UI must not disable a playable
  chime just because waveform analysis is unavailable.
- **CSS playback evidence freezes in the Browser pane.** DOM lifecycle and
  native media state are the reliable checks there.
- **Packed readout effects remain duplicated.** That known metadata path is
  outside P1e and must not justify infrastructure expansion.
- **Document visibility remains browser-owned.** The pilot does not establish
  global hidden-tab audio policy.

## Stop/Go Gate for the Next Lifecycle Phase

Return to lifecycle roadmap selection only if:

- Chime migrated with isActive alone and no host, renderer, store, persistence,
  culling, or generic audio layer;
- controlled tests prove abort/ignore behavior, online close, restart-only
  playback, no output overlap, and StrictMode cleanup;
- real Chromium evidence proves the shipped WAV decodes, rings from a gesture,
  resets silently across scene transitions, and retains derived waveform state;
- unavoidable Offline decode tail work is short and acceptable for this
  2.8-second asset;
- the full gate is green.

Stop and return to audio/lifecycle design if stale decode writes are possible,
online contexts leak or require user activation merely for analysis, pause
does not reliably stop output, rapid scene churn makes duplicate decode
unacceptable, native buffer release becomes a requirement, or implementation
needs shared state or infrastructure.

A green gate completes the bounded Diagram → rAF/WebGL → video → audio evidence
sequence. It authorizes Anchor to choose and plan the next roadmap slice—such
as remaining effectful-slide rollout, culling semantics, or the dual-instance
architecture decision—but authorizes none of those implementations. P1e does
not direct Maker to begin.
