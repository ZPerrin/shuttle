/**
 * The attention field — a per-deck scalar (0..1) fed by multiple sources and
 * decaying over time. Pure and deterministic: no clock is read internally;
 * every method that needs the current time takes `now` as a parameter, so a
 * test can drive the whole envelope with injected timestamps.
 *
 * Per deck, two kinds of live contribution are kept and the deck's value is the
 * capped max of them:
 *   - decay (spike): an impulse that falls off exponentially from `strength`
 *     with the configured half-life — value(now) = strength · 2^(-Δt/halfLife).
 *   - hold (sustain): a constant `strength` held while the source is engaged; on
 *     release it converts to a spike decaying from that level at the release
 *     moment, so a let-go hover fades rather than snapping to zero.
 * Contributions below {@link FLOOR} are pruned on evaluate.
 *
 * Tuning (defaults): half-life 3000ms; callers land keyboard/click spikes at
 * 1.0 and hover sustains at 0.7. A fresh keypress therefore outranks a resting
 * pointer for ~2s — 1.0·2^(-t/3000) crosses below 0.7 − 0.08 (the leader
 * hysteresis) at t ≈ 2.07s — before hover, carried by recency, takes the gaze.
 */

export type AttentionEvent =
  | { kind: "spike"; deckId: string; strength: number; at: number }
  | { kind: "sustain"; deckId: string; strength: number; at: number }
  | { kind: "release"; deckId: string; at: number };

export type AttentionSnapshot = Map<string, number>;

const FLOOR = 0.02;
const DEFAULT_HALF_LIFE_MS = 3000;
const DEFAULT_HYSTERESIS = 0.08;

type Contribution = {
  /** A decaying impulse: strength at `at`, halving every half-life after. */
  decay?: { strength: number; at: number };
  /** A constant level held while a source (hover) is engaged. */
  hold?: number;
};

export class AttentionField {
  private readonly halfLifeMs: number;
  private readonly decks = new Map<string, Contribution>();
  private readonly listeners = new Set<(event: AttentionEvent) => void>();

  constructor(opts?: { halfLifeMs?: number }) {
    this.halfLifeMs = opts?.halfLifeMs ?? DEFAULT_HALF_LIFE_MS;
  }

  apply(event: AttentionEvent): void {
    const deck = this.decks.get(event.deckId) ?? {};

    if (event.kind === "spike") {
      // Keep whichever impulse is stronger at this instant, so a small spike
      // never clobbers a still-hot one.
      const current = deck.decay ? this.decayValue(deck.decay, event.at) : 0;
      if (event.strength >= current) {
        deck.decay = { strength: event.strength, at: event.at };
      }
    } else if (event.kind === "sustain") {
      deck.hold = Math.max(deck.hold ?? 0, event.strength);
    } else {
      // release: the held level begins decaying from the release moment.
      if (deck.hold !== undefined) {
        const current = deck.decay ? this.decayValue(deck.decay, event.at) : 0;
        if (deck.hold >= current) {
          deck.decay = { strength: deck.hold, at: event.at };
        }
        deck.hold = undefined;
      }
    }

    this.decks.set(event.deckId, deck);
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  evaluate(now: number): AttentionSnapshot {
    const snapshot: AttentionSnapshot = new Map();

    for (const [deckId, deck] of this.decks) {
      if (deck.decay && this.decayValue(deck.decay, now) < FLOOR) {
        deck.decay = undefined;
      }

      if (deck.hold === undefined && !deck.decay) {
        this.decks.delete(deckId);
        continue;
      }

      const value = this.rawValue(deck, now);
      if (value >= FLOOR) {
        snapshot.set(deckId, value);
      }
    }

    return snapshot;
  }

  leader(now: number, opts?: { current?: string | null; hysteresis?: number }): string | null {
    const hysteresis = opts?.hysteresis ?? DEFAULT_HYSTERESIS;
    let best: string | null = null;
    let bestValue = 0;

    for (const [deckId, deck] of this.decks) {
      const value = this.rawValue(deck, now);
      if (value > bestValue) {
        best = deckId;
        bestValue = value;
      }
    }

    if (best === null || bestValue < FLOOR) {
      return null;
    }

    const current = opts?.current ?? null;
    if (current && current !== best && this.decks.has(current)) {
      const currentValue = this.rawValue(this.decks.get(current) as Contribution, now);
      // The reigning leader keeps the crown until a rival clears the margin.
      if (bestValue <= currentValue + hysteresis) {
        return current;
      }
    }

    return best;
  }

  subscribe(listener: (event: AttentionEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private rawValue(deck: Contribution, now: number): number {
    const decayed = deck.decay ? this.decayValue(deck.decay, now) : 0;
    const held = deck.hold ?? 0;
    return Math.min(1, Math.max(decayed, held));
  }

  private decayValue(decay: { strength: number; at: number }, now: number): number {
    const elapsed = Math.max(0, now - decay.at);
    return decay.strength * Math.pow(2, -elapsed / this.halfLifeMs);
  }
}
