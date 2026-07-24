import { useCallback, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { ChromeLayoutState } from "./chromeLayout";
import { APP_CHROME_ITEM_IDS, defaultAppChromeLayout } from "./appChromeLayout";
import { clearChromeLayout, loadChromeLayout, saveChromeLayout } from "./chromeLayoutStore";

/**
 * useChromeLayout — owns the app chrome's arrangement: a persisted
 * ChromeLayoutState seeded from storage (or the default), auto-saved on every
 * change, and resettable back to the default. Lifted out of AppChrome so a
 * consumer that only renders a panel (the Settings drawer) can still reset it.
 */
export function useChromeLayout(): {
  layout: ChromeLayoutState;
  setLayout: Dispatch<SetStateAction<ChromeLayoutState>>;
  resetLayout: () => void;
} {
  const [layout, setLayoutState] = useState<ChromeLayoutState>(
    () => loadChromeLayout(APP_CHROME_ITEM_IDS) ?? defaultAppChromeLayout(),
  );

  const setLayout = useCallback((action: SetStateAction<ChromeLayoutState>) => {
    setLayoutState((current) => {
      const next =
        typeof action === "function"
          ? (action as (c: ChromeLayoutState) => ChromeLayoutState)(current)
          : action;
      saveChromeLayout(next);
      return next;
    });
  }, []);

  const resetLayout = useCallback(() => {
    clearChromeLayout();
    setLayoutState(defaultAppChromeLayout());
  }, []);

  return { layout, setLayout, resetLayout };
}
