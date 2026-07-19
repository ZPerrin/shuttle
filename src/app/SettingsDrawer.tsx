import type { CommandId } from "./commands";
import type { MotionPreference } from "../canvas/motion";
import type { AttentionPreference } from "../canvas/attention";
import type { ThemePreference } from "./theme";

type SettingsDrawerProps = {
  theme: ThemePreference;
  motion: MotionPreference;
  attention: AttentionPreference;
  onCommand: (id: CommandId) => void;
  onToggleMotion: () => void;
};

/** The settings body carrying chrome-wide preferences: theme, motion, and attention. */
export function SettingsDrawer({
  theme,
  motion,
  attention,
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
        <span>Attention</span>
        <input
          type="checkbox"
          checked={attention === "on"}
          onChange={() => onCommand("chrome.attention.toggle")}
          aria-label="Attention"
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
