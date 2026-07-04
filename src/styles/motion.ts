import { tokens } from "./tokens";

export type MotionPresetName = "instant" | "focus" | "overlay";

export type MotionPreset = {
  durationMs: number;
  easing: string;
};

export const motionPresets: Record<MotionPresetName, MotionPreset> = {
  instant: {
    durationMs: 0,
    easing: "linear",
  },
  focus: {
    durationMs: 360,
    easing: tokens.motion.ease,
  },
  overlay: {
    durationMs: 180,
    easing: tokens.motion.ease,
  },
};

export function shouldReduceMotion(mediaQueryList?: Pick<MediaQueryList, "matches"> | null): boolean {
  return Boolean(mediaQueryList?.matches);
}
