/** What the host bridge tells the host: the ends of picks and its failures. */

import { useCallback, useState, type RefObject } from "react";

import { FrameError } from "@mokly/frame/internal";

import { viewerFailures } from "../host/failures.js";
import type { ViewerEvents } from "../host/types.js";
import { AbsentInstanceError } from "../shell/frame_instances.js";

import { PickEndDelivery } from "./pick_end_delivery.js";

/** One delivery of pick ends and one failure report for each bridge. */
export function useHostBridgeReports(
  callbacks: RefObject<ViewerEvents>,
  active: RefObject<boolean>,
) {
  const [pickEnds] = useState(
    () => new PickEndDelivery(() => callbacks.current),
  );
  const [report] = useState(() =>
    viewerFailures(
      () => callbacks.current,
      () => {
        // The host hears the end of a pick before the failure that ended it,
        // and can unmount the viewer there.
        pickEnds.deliver();
        return active.current;
      },
    ),
  );
  /** An element operation rejects with the error code of the frame. */
  const reportElement = useCallback(
    (error: unknown) => {
      const safe = report(error, "frame", "element");
      return error instanceof FrameError ? error : safe;
    },
    [report],
  );
  /** An instance operation rejects with the code of a match that failed. */
  const reportInstance = useCallback(
    (error: unknown) => {
      const safe = report(error, "frame");
      return error instanceof AbsentInstanceError ? error : safe;
    },
    [report],
  );
  return { pickEnds, report, reportElement, reportInstance };
}
