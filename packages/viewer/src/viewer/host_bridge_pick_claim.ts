/** The claim rule that every host pick follows, of an instance or of an element. */

import type { ShellInspectionController } from "../shell/frame_inspection_controller.js";
import type { ShellInspectionClaim } from "../shell/frame_inspection_types.js";

interface ClaimWatch {
  claim: ShellInspectionClaim;
  readonly inspection: ShellInspectionController;
  replacing: boolean;
  readonly unsubscribe: () => void;
}

/**
 * Watch the inspection claim of the host pick. When another owner takes the
 * claim, such as a host highlight of either target or Highlight components,
 * `lost` runs at once, inside that owner's call. A snapshot without an
 * active claim ends nothing here: the controller also releases the claim of
 * a pick whose own `startPick` failed, and that pick ends with the reason of
 * its failure. An older claim ends nothing for the same reason: it belongs to
 * the highlight that shows again after that failure. A host clear ends the
 * pick in its own call instead. The viewer's own restore of a pick is not
 * another owner: it takes the claim again inside `replace`, and the watch
 * follows the new claim. One watch runs at a time, until `stop`.
 */
export class ViewerPickClaim {
  private watching: ClaimWatch | undefined;

  watch(
    inspection: ShellInspectionController,
    claim: ShellInspectionClaim,
    lost: () => void,
  ): void {
    this.stop();
    const watch: ClaimWatch = {
      claim,
      inspection,
      replacing: false,
      unsubscribe: inspection.subscribe(() => {
        const active = inspection.getSnapshot().active;
        if (!watch.replacing && active && active.id > watch.claim.id) lost();
      }),
    };
    this.watching = watch;
  }

  /**
   * Run the viewer's own release and retake of the pick's claim, and then
   * watch the pick claim that it took. The claims between them end nothing.
   */
  replace<T>(take: () => T): T {
    const watch = this.watching;
    if (!watch) return take();
    watch.replacing = true;
    try {
      return take();
    } finally {
      watch.replacing = false;
      const claim = watch.inspection.getSnapshot().active;
      if (claim?.kind === "pick") watch.claim = claim;
    }
  }

  stop(): void {
    const watch = this.watching;
    this.watching = undefined;
    watch?.unsubscribe();
  }
}
