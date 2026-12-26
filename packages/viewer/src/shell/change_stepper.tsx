/**
 * The change stepper of the main region, under the
 * [change stepper](../../../../docs/protocol/mokly-changes-controls.md#change-stepper):
 * the routed entry's place among the entries that the Changes filter lists.
 * The main region holds it beside the routed view, so it stays mounted while
 * a step opens another entry, and a repeated press needs no pointer move.
 * `@mokly/ui/change-stepper` draws it on the canvas.
 */

import { useMemo } from "react";

import { ChangeStepper } from "@mokly/ui/change-stepper";

import { useCanvasLayout } from "./canvas_layout.js";
import { changePosition } from "./change_position.js";
import { useShellStore } from "./store_context.js";

/**
 * The steps open the entries before and after the routed one at their
 * catalogue rows' addresses, which name no viewport and no scheme, so the
 * shell's sticky selection stays, and the store keeps the selected tab. A
 * route without an entry, and an entry that the Changes filter does not list,
 * have no stepper. In the compact layout it hides while a sheet is open, as
 * the dock does, so its steps take no focus under the sheet.
 */
export function EntryChangeStepper() {
  const { context, sections, state } = useShellStore();
  const covered = !useCanvasLayout() && state.sheet !== undefined;
  const { view } = state.route;
  const path = view.kind === "target" ? view.target.entry.path : undefined;
  // The list walks every row of the catalogue, so it waits for a change of
  // the sections or the context, which the store keeps between renders.
  const position = useMemo(
    () =>
      path === undefined
        ? undefined
        : changePosition(sections, context, {
            path,
            snapshotId: context.snapshotId,
          }),
    [context, path, sections],
  );
  return position && !covered ? (
    <ChangeStepper
      nextHref={position.next?.href}
      position={position.position}
      previousHref={position.previous?.href}
      total={position.total}
    />
  ) : null;
}
