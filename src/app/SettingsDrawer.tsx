import { useState } from "react";
import type { MotionPreference } from "../canvas/motion";

type SettingsDrawerProps = {
  motion: MotionPreference;
  onToggleMotion: () => void;
  /** The "Movable chrome" preference (src/chrome/movableChrome). */
  movableChrome: boolean;
  onToggleMovableChrome: () => void;
  /** Restore the chrome to its default arrangement (recovers a tab dragged
   *  off-screen). */
  onResetChrome: () => void;
};

/**
 * The settings body carrying chrome-wide preferences. Dark mode moved out with
 * the chrome graduation (2026-07-21) — theme lives on the cluster's ☀/☾
 * button. Auto save is a wanted-on-the-surface row: it flips, and nothing
 * rides behind it yet.
 */
export function SettingsDrawer({
  motion,
  onToggleMotion,
  movableChrome,
  onToggleMovableChrome,
  onResetChrome,
}: SettingsDrawerProps) {
  const [autoSave, setAutoSave] = useState(true);

  return (
    <div className="settings-drawer-body">
      <h3 className="command-index-heading">Settings</h3>
      <div className="settings-drawer-row">
        <span>Reduce motion</span>
        <input
          type="checkbox"
          checked={motion === "reduced"}
          onChange={onToggleMotion}
          aria-label="Reduce motion"
        />
      </div>
      <div className="settings-drawer-row">
        <span>Auto save</span>
        <input
          type="checkbox"
          checked={autoSave}
          onChange={() => setAutoSave((current) => !current)}
          aria-label="Auto save"
        />
      </div>
      <div className="settings-drawer-row">
        <span>Movable chrome</span>
        <input
          type="checkbox"
          checked={movableChrome}
          onChange={onToggleMovableChrome}
          aria-label="Movable chrome"
        />
      </div>
      <button type="button" className="settings-drawer-action" onClick={onResetChrome}>
        Reset chrome layout
      </button>
    </div>
  );
}
