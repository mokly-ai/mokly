import { zoomPill } from "../../library/canvas/zoom-pill.js";
import { optional, useDesignInstance } from "../../library/composition.js";
import { keySheet } from "../../library/keys/key-sheet.js";
import { keysButton } from "../../library/keys/keys-button.js";
import { useDesignNavigation } from "../../parts/design_navigation.js";

import type { PanelTab } from "./panel.js";

/** The controls of the zoom pill, whose tooltip a hover shows. */
const ZOOM_HINTS = ["zoom-out", "zoom-in", "actual-size", "fit"] as const;
type ZoomHint = (typeof ZOOM_HINTS)[number];

/**
 * The control that the pointer hovers, whose tooltip names its key: a zoom
 * control, a tab of the right panel, or the Keyboard shortcuts button.
 */
export type CanvasHint = ZoomHint | PanelTab | "keys";

/** The key sheet that an artboard shows open, with its switch's state. */
export interface CanvasKeys {
  /** Whether single-key shortcuts are on, as the browser remembers. */
  singleKeys: boolean;
}

/** Whether the hovered control is a control of the zoom pill. */
function isZoomHint(hint: CanvasHint | undefined): hint is ZoomHint {
  return ZOOM_HINTS.some((zoom) => zoom === hint);
}

/**
 * The bottom of the canvas between the panels: the zoom pill, and beside it
 * the Keyboard shortcuts button, in the pill's surface. The button opens the
 * key sheet, so a reader without the keys reaches the sheet and its switch.
 */
export function ZoomPlace({
  hint,
  zoom,
}: {
  hint: CanvasHint | undefined;
  zoom: number | undefined;
}) {
  const transitions = useDesignNavigation().canvas ?? {};
  const zoomInstance = useDesignInstance("zoom");
  return (
    <div
      className="cv-zoom-place"
      data-keys-only={zoom === undefined ? "" : undefined}
    >
      {zoom !== undefined ? (
        <zoomPill.Component
          moklyInstance={zoomInstance}
          zoom={zoom}
          presentation="pill"
          {...optional("zoomInDestination", transitions.zoomIn)}
          {...optional("zoomOutDestination", transitions.zoomOut)}
          {...optional("actualSizeDestination", transitions.actualSize)}
          {...optional("fitDestination", transitions.fit)}
          {...optional("hint", isZoomHint(hint) ? hint : undefined)}
        />
      ) : null}
      <keysButton.Component
        moklyInstance={useDesignInstance("keys")}
        presentation="pill"
        {...optional("destination", transitions.keys)}
        {...optional("hint", hint === "keys" ? true : undefined)}
      />
    </div>
  );
}

/**
 * The key sheet over the artboard: a scrim over the whole shell, and the
 * sheet centred on it, or a bottom sheet in the compact form. A Canvas
 * artboard draws an Apple platform. Close opens
 * the artboard that the sheet's close transition names.
 */
export function KeySheetLayer({ keys }: { keys: CanvasKeys }) {
  const transitions = useDesignNavigation().canvas ?? {};
  return (
    <div className="cv-keys-layer">
      <div aria-hidden="true" className="cv-keys-scrim" />
      <div className="cv-keys-place">
        <keySheet.Component
          moklyInstance={useDesignInstance("key-sheet")}
          platform="apple"
          singleKeys={keys.singleKeys}
          {...optional("closeDestination", transitions.close)}
        />
      </div>
    </div>
  );
}
