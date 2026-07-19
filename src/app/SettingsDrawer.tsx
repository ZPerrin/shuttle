import type { CommandId } from "./commands";
import type { MotionPreference } from "../canvas/motion";
import type { ThemePreference } from "./theme";

type SettingsDrawerProps = {
  theme: ThemePreference;
  motion: MotionPreference;
  onCommand: (id: CommandId) => void;
  onToggleMotion: () => void;
};

/** The settings body carrying chrome-wide preferences: theme and motion. */
export function SettingsDrawer({
  theme,
  motion,
  onCommand,
  onToggleMotion,
}: SettingsDrawerProps) {
  return (
    <div className="settings-drawer-body">
      <h3 className="command-index-heading">Settings</h3>
      <div className="settings-drawer-row">
        <span>Dark mode</span>
        <input
          type="checkbox"
          checked={theme === "dark"}
          onChange={() => onCommand("chrome.theme.toggle")}
          aria-label="Dark mode"
        />
      </div>
      <div className="settings-drawer-row">
        <span>Reduce motion</span>
        <input
          type="checkbox"
          checked={motion === "reduced"}
          onChange={onToggleMotion}
          aria-label="Reduce motion"
        />
      </div>
    </div>
  );
}
