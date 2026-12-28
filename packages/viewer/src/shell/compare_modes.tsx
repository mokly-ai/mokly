/**
 * The compare modes of a screen's or a component's Changes section, under the
 * [screen controls](../../../../docs/protocol/mokly-changes-controls.md#screen-controls):
 * a workspace that offers its compare, as a variant set does while a shown
 * row compares, offers every mode, and any other workspace none. While
 * Browse is the selected tab, the mode keys select an offered mode. This
 * container reads the workspace's compare and the Scroll together choice;
 * `@mokly/ui/compare-modes` draws the row of modes, the switch and Refresh.
 */

import type { ReactNode } from "react";

import {
  CompareModes,
  type CompareControl,
  type CompareMode,
} from "@mokly/ui/compare-modes";

import { useShellKeyAction } from "./shell_key_bindings.js";
import { useShellKeyHints } from "./shell_key_sheet.js";
import type { ShellKeyId } from "./shell_key_table.js";
import { useScrollTogether } from "./use_scroll_together.js";
import type { WorkspaceComparison } from "./workspace_comparison.js";

/** The commands of the modes, of Scroll together and of Refresh. */
const COMPARE_KEYS = {
  current: "compare-current",
  difference: "compare-difference",
  overlay: "compare-overlay",
  refresh: "refresh",
  scrollTogether: "scrollTogether",
  side: "compare-side",
  swipe: "compare-swipe",
} as const satisfies Record<CompareControl, ShellKeyId>;

/** Select a compare mode while the section shows. */
export function useCompareModeKeyAction(
  shown: boolean,
  selectMode: (mode: CompareMode) => void,
): void {
  useShellKeyAction("compare", (mode) => {
    if (!shown) return false;
    selectMode(mode);
    return true;
  });
}

/**
 * The compare modes of the Changes section, or nothing for a workspace that
 * offers none, and their keys while `selected`, which Browse is while it is
 * the selected tab.
 */
export function useCompareModes({
  compare,
  offered,
  selected,
}: {
  compare: WorkspaceComparison;
  /**
   * Whether the workspace offers its compare modes, as a variant set does
   * while a shown row compares.
   */
  offered: boolean;
  selected: boolean;
}): ReactNode {
  const together = useScrollTogether();
  const { controller } = compare;
  const shown = selected && offered;
  useCompareModeKeyAction(shown, controller.selectMode);
  // Any compared row's generation can be renewed, also when the routed
  // row does not compare.
  const loaded = (controller.generations?.size ?? 0) > 0;
  const compareShown = shown && controller.mode !== "current";
  useShellKeyAction("scrollTogether", () => {
    if (!compareShown) return false;
    together.set(!together.on);
    return true;
  });
  useShellKeyAction("refresh", () => {
    if (!compareShown || !loaded) return false;
    controller.refresh();
    return true;
  });
  const keyHints = useShellKeyHints(COMPARE_KEYS);
  if (!offered) return undefined;
  return (
    <CompareModes
      keyHints={keyHints}
      loaded={loaded}
      mode={controller.mode}
      onMode={controller.selectMode}
      onRefresh={controller.refresh}
      onTogether={together.set}
      together={together.on}
    />
  );
}
