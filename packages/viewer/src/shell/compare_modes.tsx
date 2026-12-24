/**
 * The compare modes of a screen's or a component's Changes section, under the
 * [screen controls](../../../../docs/protocol/mokly-changes-controls.md#screen-controls):
 * a workspace that offers its compare, as a variant set does while a shown
 * row compares, offers every mode, and any other workspace none. While
 * Browse is the selected tab, the mode keys select an offered mode. This
 * container reads the workspace's compare and the Scroll together choice;
 * `@mokly/ui/compare-modes` draws the row of modes, the frame chips of Side by
 * side, the switch and Refresh.
 */

import type { ReactNode } from "react";

import {
  CompareModes,
  type CompareControl,
  type CompareFrame,
  type CompareMode,
} from "@mokly/ui/compare-modes";

import type { ComparisonFramePlan } from "./comparison_rows.js";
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
 * The chip of each shown frame whose row compares, in the canvas's order, or
 * of each view of a removed component or variant, which passes no compared
 * frames: the frame's own name, such as `Desktop · Light`, and its kind.
 */
export function compareFrames(
  plans: ReadonlyMap<
    string,
    Pick<ComparisonFramePlan, "key" | "kind" | "name">
  >,
  compared: readonly { key: string }[] | undefined,
): CompareFrame[] {
  const keys = compared && new Set(compared.map(({ key }) => key));
  return [...plans.values()]
    .filter((plan) => !keys || keys.has(plan.key))
    .map((plan) => ({ key: plan.key, kind: plan.kind, label: plan.name }));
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
      frame={controller.comparedFrame}
      frames={compareFrames(compare.canvas.plans, compare.compared)}
      keyHints={keyHints}
      loaded={loaded}
      mode={controller.mode}
      onFrame={controller.setComparedFrame}
      onMode={controller.selectMode}
      onRefresh={controller.refresh}
      onTogether={together.set}
      together={together.on}
    />
  );
}
