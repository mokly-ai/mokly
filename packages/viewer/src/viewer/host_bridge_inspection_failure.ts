/** The one transition of a failed frame request of the shown inspection. */

import { useCallback } from "react";

import type { viewerFailures } from "../host/failures.js";
import type { PickEnd, PickTarget } from "../host/types.js";

import type { Picking } from "./picking.js";

/**
 * End an active instance pick once with `error`, and then report the failure
 * as `frame`. A highlight stays, because its next good measurement draws it
 * again. A pick that still activates also stays: its own `startPick` ends it.
 */
export function useInspectionFailure(
  picking: Picking,
  clearInspection: (reason?: PickEnd) => void,
  report: ReturnType<typeof viewerFailures>,
  /** The kind of target that the shown pick or highlight names. */
  shownTarget: () => PickTarget,
): (error: unknown) => void {
  return useCallback(
    (error) => {
      if (picking.active && picking.target === "instance")
        clearInspection({ reason: "error" });
      report(error, "frame", shownTarget());
    },
    [clearInspection, picking, report, shownTarget],
  );
}
