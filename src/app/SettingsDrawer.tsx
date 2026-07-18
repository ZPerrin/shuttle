import type { CommandId } from "./commands";
import type { MotionPreference } from "../canvas/motion";
import type { ThemePreference } from "./theme";
import { Drawer } from "./Shelf";

type SettingsDrawerProps = {
  isOpen: boolean;
  theme: ThemePreference;
  motion: MotionPreference;
  onCommand: (id: CommandId) => void;
  onToggleMotion: () => void;
};

/** The bottom-edge drawer carrying chrome-wide preferences: theme and motion. */
export function SettingsDrawer({
  isOpen,
  theme,
  motion,
  onCommand,
  onToggleMotion,
}: SettingsDrawerProps) {
  return (
    <Drawer id="settings-drawer" edge="bottom" isOpen={isOpen} label="Settings">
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
    </Drawer>
  );
}
