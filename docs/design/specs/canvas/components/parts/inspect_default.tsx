import type { CanvasFrameSpec } from "../../parts/frames.js";
import { InspectProps } from "../../parts/inspect.js";
import { InspectBody, InspectLayers } from "../../parts/inspect_layers.js";
import { InspectFrameSelected } from "../../parts/inspect_selection.js";
import { ACTION_LAYERS } from "../../parts/layer_components.js";

import { DEFAULT_FIELD_COUNT, DefaultControls } from "./props.js";

/**
 * Inspect for the Action's saved variant Default on the Action branch, with
 * its Light frame selected, and on a phone its frame of the appearance's
 * scheme: the Layers tree of that frame, and the selected frame. Inspect
 * shows the current frames whatever mode the Changes tab holds. Where Inspect
 * draws Props, it edits Default, also while Overlay stays chosen there. A
 * leaf component renders no registered component, so its tree lists elements
 * alone.
 */
export function DefaultInspect({
  frame,
}: {
  /** Default's selected frame. */
  frame: CanvasFrameSpec;
}) {
  return (
    <InspectBody
      layers={<InspectLayers frames={[frame]} nodes={ACTION_LAYERS.default} />}
    >
      <InspectFrameSelected frame={frame} variant="Default" />
      <InspectProps count={DEFAULT_FIELD_COUNT} initial open>
        <DefaultControls />
      </InspectProps>
    </InspectBody>
  );
}
