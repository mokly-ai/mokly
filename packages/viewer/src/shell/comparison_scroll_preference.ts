/**
 * The reader's Scroll together choice, a switch preference: standalone Serve
 * and export keep it in origin storage; an embedded viewer keeps it in memory
 * for its mount and never touches storage.
 */

import {
  memorySwitch,
  parseSwitch,
  storedSwitch,
  type PreferenceStorage,
  type SwitchPreference,
} from "./switch_preference.js";

/** Origin-local key holding `on` or `off`. */
export const SCROLL_TOGETHER_STORAGE_KEY = "mokly:comparison-scroll-together";

/** One mount's Scroll together choice, observable by React. */
export type ScrollTogetherPreference = SwitchPreference;

/** Only an exact `off` turns Scroll together off. */
export function parseScrollTogether(value: string | null | undefined): boolean {
  return parseSwitch(value);
}

/** The standalone preference over origin storage. */
export function storedScrollTogether(
  storage: () => PreferenceStorage | undefined,
): ScrollTogetherPreference {
  return storedSwitch(SCROLL_TOGETHER_STORAGE_KEY, storage);
}

/** An embedded viewer's preference, kept in memory for its mount. */
export function memoryScrollTogether(): ScrollTogetherPreference {
  return memorySwitch();
}

/** Scroll together for a shell without a comparison host: always on. */
export const FIXED_SCROLL_TOGETHER: ScrollTogetherPreference = {
  read: () => true,
  subscribe: () => () => undefined,
  write: () => undefined,
};
