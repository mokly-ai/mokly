import { SupersededFrameGeometry } from "./frame_geometry.js";
import type { InspectionWork } from "./inspection_work.js";
import { ObsoleteInspection } from "./inspection_work.js";

/** Fence geometry cancellation as an obsolete public inspection operation. */
export function runInspection<T>(
  work: InspectionWork,
  action: (current: () => boolean, signal: AbortSignal) => Promise<T>,
): Promise<T> {
  return work.run(async () => {
    try {
      return await action(work.current, work.signal);
    } catch (error) {
      if (error instanceof SupersededFrameGeometry)
        throw new ObsoleteInspection();
      throw error;
    }
  });
}
