import { PropsMessage } from "../../../../../../packages/ui/src/props-panel/props-panel.js";
import { CONTROLS_COPY } from "../../../components/controls/parts/copy.js";
import type { CanvasFrameSpec } from "../../parts/frames.js";
import { InspectProps } from "../../parts/inspect.js";
import { InspectBody, InspectLayers } from "../../parts/inspect_layers.js";
import { ScreenInspect } from "../../parts/inspect_screen.js";
import { InspectFrameSelected } from "../../parts/inspect_selection.js";
import { DETAILS_INSTANCES } from "../../parts/instance_records.js";
import type { SelectionFrame } from "../../parts/instances.js";
import { DETAILS_LAYERS } from "../../parts/layer_screens.js";

import { CompactSavedProps } from "./props.js";

/**
 * Inspect for the removed Compact on its parent's variant set, with its
 * frame selected: the frame holds the message of its missing current
 * version, so the Layers tree names that the view cannot be inspected, and
 * the Selection section holds the selected frame. Where Inspect draws Props,
 * it shows Compact's saved props read-only.
 */
export function RemovedInspect({
  frame,
}: {
  /** Compact's selected frame. */
  frame: CanvasFrameSpec;
}) {
  return (
    <InspectBody
      layers={
        <InspectLayers frames={[frame]} nodes={[]} status="unavailable" />
      }
    >
      <InspectFrameSelected frame={frame} initial variant="Compact" />
      <InspectProps>
        <CompactSavedProps />
      </InspectProps>
    </InspectBody>
  );
}

/** The shell's line while a view's component preview loads. */
const WAITING = "Waiting for the component preview.";

/** A state of Details' screen inspection. */
export type InspectionState = "unavailable" | "waiting";

/**
 * Inspect for Details while its view's usage is not ready: waiting until
 * the frame adopts it, or unavailable because the view has no inspection
 * metadata. The Layers tree's head says which, and never claims an empty
 * list. Where Inspect draws Props, it waits too, or says that props are
 * unavailable, because Details supplies no props of its own.
 */
export function InspectionInspect({
  frames,
  state,
}: {
  /** The shown frames, whose page the tree lists. */
  frames: readonly SelectionFrame[];
  state: InspectionState;
}) {
  const waiting = state === "waiting";
  return (
    <ScreenInspect
      frames={frames}
      instances={DETAILS_INSTANCES}
      layers={DETAILS_LAYERS.nodes}
      props={{
        body: (
          <PropsMessage pending={waiting}>
            {waiting ? WAITING : CONTROLS_COPY.propsUnavailable}
          </PropsMessage>
        ),
      }}
      records={state}
    />
  );
}
