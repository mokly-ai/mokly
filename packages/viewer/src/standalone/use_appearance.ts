/** One React appearance owner for the lifetime of the standalone shell. */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import type { ViewerTheme } from "../host/types.js";
import type { AppearanceState } from "../shell/appearance.js";
import { THEME_ATTRIBUTE } from "../shell/theme.js";

import { effectiveScheme, storeAppearance } from "./preference.js";
import { appearanceStorage, type EffectiveAppearance } from "./startup.js";

export interface StandaloneAppearance extends AppearanceState {
  scheme: "dark" | "light";
}

/**
 * Keep the reader's choice, system changes, and restoration in one owner.
 * Only the reader's choice and the system set the appearance: a route never
 * changes it.
 */
export function useStandaloneAppearance(
  win: Window,
  initial: EffectiveAppearance,
): StandaloneAppearance {
  const [theme, setTheme] = useState(initial.theme);
  const [systemDark, setSystemDark] = useState(initial.scheme === "dark");
  const scheme = effectiveScheme(theme, systemDark);
  const onChange = useCallback(
    (next: ViewerTheme) => {
      storeAppearance(appearanceStorage(win), next);
      setTheme(next);
    },
    [win],
  );
  useLayoutEffect(() => {
    win.document.documentElement.setAttribute(THEME_ATTRIBUTE, theme);
  });

  useEffect(() => {
    const media = win.matchMedia("(prefers-color-scheme: dark)");
    const refresh = () => setSystemDark(media.matches);
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      refresh();
      win.document.documentElement.setAttribute(
        THEME_ATTRIBUTE,
        themeRef.current,
      );
    };
    refresh();
    media.addEventListener("change", refresh);
    win.addEventListener("pageshow", restored);
    return () => {
      media.removeEventListener("change", refresh);
      win.removeEventListener("pageshow", restored);
    };
  }, [win]);
  const themeRef = useRef(theme);
  themeRef.current = theme;
  return { ready: true, theme, scheme, onChange };
}
