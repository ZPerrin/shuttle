/**
 * Pendulum + escapement timing.
 *
 * The pendulum swings with the small-angle period T = 2π√(L/g). Each
 * zero-crossing of the swing is a beat; the escape wheel is locked between
 * beats and slips half a tooth pitch per beat, so two beats — one full swing —
 * advance it exactly one tooth. This is where time comes from.
 */

import { TAU } from "./gears";

export const GRAVITY = 9.80665;

/** Small-angle pendulum period, seconds. */
export const pendulumPeriod = (lengthMeters: number, gravity = GRAVITY): number =>
  TAU * Math.sqrt(lengthMeters / gravity);

/** Two beats (ticks) per period. */
export const beatsPerMinute = (lengthMeters: number, gravity = GRAVITY): number =>
  120 / pendulumPeriod(lengthMeters, gravity);

/** Swing angle from vertical at time t; starts at full amplitude. */
export const pendulumAngle = (time: number, period: number, amplitude: number): number =>
  amplitude * Math.cos((TAU * time) / period);

/**
 * Beat phase: crosses an integer at every pendulum zero-crossing (t = T/4,
 * 3T/4, ...), i.e. at every beat.
 */
export const beatPhase = (time: number, period: number): number => (2 * time) / period + 0.5;

/** Number of beats released by time t. */
export const beatCount = (time: number, period: number): number =>
  Math.max(0, Math.floor(beatPhase(time, period)));

/**
 * Escape wheel angle: locked between beats, slipping half a tooth pitch in a
 * quick release (the leading `releaseFraction` of each beat interval). Over
 * one full pendulum period the wheel advances exactly one tooth pitch.
 */
export const escapeWheelAngle = (
  time: number,
  period: number,
  teeth: number,
  releaseFraction = 0.18,
): number => {
  const halfPitch = Math.PI / teeth;
  const phase = beatPhase(time, period);
  const whole = Math.floor(phase);
  const fraction = phase - whole;
  const advance = whole + Math.min(fraction / releaseFraction, 1) - 1;
  return Math.max(0, advance) * halfPitch;
};

/** 1 at the instant of a tick, decaying to 0 over `decay` of a beat interval. */
export const tickIntensity = (time: number, period: number, decay = 0.35): number => {
  const phase = beatPhase(time, period);
  const whole = Math.floor(phase);
  if (whole < 1) {
    return 0;
  }
  const sinceBeat = phase - whole;
  return Math.max(0, 1 - sinceBeat / decay);
};
