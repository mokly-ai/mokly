import { NoPropsPanel } from "../../../components/controls/parts/limits.js";
import type { CanvasFrameSpec } from "../../parts/frames.js";
import { DETAILS_SUBJECT } from "../../parts/inspect_details.js";
import {
  InspectBody,
  InspectLayers,
  listedFrames,
  type ListedFrames,
} from "../../parts/inspect_layers.js";
import { ScreenInspect } from "../../parts/inspect_screen.js";
import { InspectFrameSelected } from "../../parts/inspect_selection.js";
import { DETAILS_INSTANCES } from "../../parts/instance_records.js";
import { DETAILS_LAYERS } from "../../parts/layer_screens.js";
import { ACTION_SUBJECT } from "../../parts/set_inspect.js";

import { CompactSavedProps } from "./props.js";

/**
 * Inspect for the removed Compact on its parent's variant set, with its
 * frame selected: the frame holds the message of its missing current
 * version, so the Layers tree names that the view cannot be inspected, and
 * the Props tab of the selected frame shows Compact's saved props read-only.
 */
export function RemovedCurrent({
  frame,
  frames,
}: {
  /** Compact's selected frame. */
  frame: CanvasFrameSpec;
  /** The set's frames. */
  frames: readonly CanvasFrameSpec[];
}) {
  return (
    <InspectBody
      layers={
        <InspectLayers
          alone
          current={frame.id}
          frames={{ frames: listedFrames(frames) }}
          nodes={[]}
          selected
          status="unavailable"
        />
      }
    >
      <InspectFrameSelected
        frame={frame}
        initial
        props={<CompactSavedProps />}
        subject={ACTION_SUBJECT}
        tab="props"
      />
    </InspectBody>
  );
}

/** A state of Details' screen inspection. */
export type InspectionState = "unavailable" | "waiting";

/**
 * Inspect for Details while its view's usage is not ready: waiting until
 * the frame adopts it, or unavailable because the view has no inspection
 * metadata. The Layers tree's head says which, and never claims an empty
 * list. Nothing is selected, so Selection holds its hint.
 */
export function InspectionInspect({
  frames,
  state,
}: {
  /** The shown frames, whose page the tree lists. */
  frames: ListedFrames;
  state: InspectionState;
}) {
  return (
    <ScreenInspect
      frames={frames}
      instances={DETAILS_INSTANCES}
      layers={DETAILS_LAYERS.nodes}
      props={<NoPropsPanel />}
      records={state}
      subject={DETAILS_SUBJECT}
    />
  );
}
