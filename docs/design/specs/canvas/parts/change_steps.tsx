import { changeStepper } from "../../library/changes/change-stepper.js";
import { optional, useDesignInstance } from "../../library/composition.js";

import type { CatalogueView } from "./catalogue.js";
import type { CanvasDestination } from "./destinations.js";
import { CANVAS_CHANGES } from "./nav_rows.js";
import type { PanelTab } from "./panel.js";
import { rowTarget } from "./row_targets.js";

/** An entry that the Changes filter of a depicted branch lists. */
export interface CanvasChange {
  /** The key of the entry's row in the catalogue. */
  key: string;
  /** The artboard that shows the entry on Browse, where one does. */
  to?: CanvasDestination | undefined;
}

/**
 * The change stepper on the canvas: the selected entry's place among the
 * entries that the Changes filter lists, in the filter's order, and the two
 * steps, which keep the right panel's tab as the catalogue's rows do. It
 * shows on every listed entry, in every tab and in either filter, also while
 * the entry loads. An entry that Changes does not list, such as a screen
 * that only a changed component affects, has none, and neither has a
 * catalogue whose comparison is not ready. A step whose entry no artboard
 * shows is a picture.
 */
export function ChangeSteps({
  tab,
  view,
}: {
  tab: PanelTab;
  view: CatalogueView;
}) {
  const instance = useDesignInstance("stepper");
  const changes =
    view.changes ?? (view.rows === undefined ? CANVAS_CHANGES : []);
  const index = changes.findIndex(({ key }) => key === view.activeKey);
  const { changesStatus = "ready", showChanges = true } = view;
  if (index === -1 || changesStatus !== "ready" || !showChanges) return null;
  const target = (at: number) => {
    const to = changes[at]?.to;
    return to === undefined ? undefined : rowTarget(to, tab);
  };
  return (
    <changeStepper.Component
      moklyInstance={instance}
      position={index + 1}
      total={changes.length}
      {...optional("previousDestination", target(index - 1))}
      {...optional("nextDestination", target(index + 1))}
    />
  );
}
