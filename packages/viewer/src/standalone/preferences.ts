/** Origin-local preferences the standalone bundle reads before its first render. */

import {
  disclosureStorageKey,
  parseDisclosureMap,
} from "../shell/disclosure_storage.js";
import {
  INSPECT_SPLIT_STORAGE_KEY,
  storedInspectShare,
} from "../shell/store_inspect_split.js";
import {
  panelMaximumFor,
  PANEL_WIDTH_STORAGE_KEY,
  storedPanelWidth,
} from "../shell/store_panel_width.js";
import type { ShellInitialState } from "../shell/store_state.js";

const WIDTH_KEY = "mokly:navigation-width:v1";
const MINIMUM_WIDTH = 192;
const MAXIMUM_WIDTH = 480;

/** The storage and viewport surface this module reads. */
export interface PreferenceWindow {
  innerWidth: number;
  localStorage?: Pick<Storage, "getItem"> | undefined;
}

/**
 * Read the stored disclosure map, the widths of the catalogue and the right
 * panel, and Inspect's split. A blocked or invalid store is a missing
 * preference, never a failure.
 */
export function readStandalonePreferences(
  win: PreferenceWindow,
  colorScheme: "dark" | "light",
): ShellInitialState {
  const read = (key: string): string | null => {
    try {
      return win.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };
  const disclosures = parseDisclosureMap(read(disclosureStorageKey));
  const maximum = Math.max(
    MINIMUM_WIDTH,
    Math.min(MAXIMUM_WIDTH, Math.floor(win.innerWidth / 2)),
  );
  const stored = Number(read(WIDTH_KEY) ?? Number.NaN);
  const inspectShare = storedInspectShare(read(INSPECT_SPLIT_STORAGE_KEY));
  const panelMaximum = panelMaximumFor(win.innerWidth);
  const panelWidth = storedPanelWidth(
    read(PANEL_WIDTH_STORAGE_KEY),
    panelMaximum,
  );
  return {
    colorScheme,
    disclosures,
    ...(inspectShare === undefined ? {} : { inspectShare }),
    navigationMaximum: maximum,
    ...(Number.isFinite(stored)
      ? {
          navigationWidth: Math.round(
            Math.max(MINIMUM_WIDTH, Math.min(maximum, stored)),
          ),
        }
      : {}),
    panelMaximum,
    ...(panelWidth === undefined ? {} : { panelWidth }),
  };
}
