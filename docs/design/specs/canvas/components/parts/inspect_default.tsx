import type { CanvasFrameSpec } from "../../parts/frames.js";
import {
  InspectBody,
  InspectLayers,
  listedFrames,
} from "../../parts/inspect_layers.js";
import { InspectFrameSelected } from "../../parts/inspect_selection.js";
import { ACTION_LAYERS } from "../../parts/layer_components.js";
import type { SelectionTab } from "../../parts/selection_section.js";
import { ACTION_SUBJECT } from "../../parts/set_inspect.js";

import { DefaultControls } from "./props.js";

/**
 * Inspect for the Action's saved variant Default on the Action branch, with
 * its Light frame selected, and on a phone its frame of the appearance's
 * scheme: the Layers tree of the set's frames, open on that frame, and the
 * selected frame. Inspect shows the current frames whatever compare mode is
 * chosen on Browse, and the Props tab edits Default, also while Overlay stays
 * chosen there. A leaf component renders no registered component, so its tree lists
 * elements alone.
 */
export function DefaultInspect({
  frame,
  frames,
  tab,
}: {
  /** Default's selected frame. */
  frame: CanvasFrameSpec;
  /** The set's frames. */
  frames: readonly CanvasFrameSpec[];
  tab?: SelectionTab | undefined;
}) {
  return (
    <InspectBody
      layers={
        <InspectLayers
          alone
          current={frame.id}
          frames={{ frames: listedFrames(frames) }}
          nodes={ACTION_LAYERS.default}
          selected
        />
      }
    >
      <InspectFrameSelected
        frame={frame}
        initial
        nodes={ACTION_LAYERS.default}
        props={<DefaultControls />}
        subject={ACTION_SUBJECT}
        tab={tab}
      />
    </InspectBody>
  );
}
