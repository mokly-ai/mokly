import { mockLink } from "@mokly/mokly";

import { PropsMessage } from "../../../../../../../packages/ui/src/props-panel/props-panel.js";
import {
  UsageList,
  UsageStatus,
  type UsageRow,
} from "../../../../../../../packages/ui/src/usage-list/usage-list.js";
import { CONTROLS_COPY } from "../../../components/controls/parts/copy.js";
import type { CanvasFrameSpec } from "../../parts/frames.js";
import { InspectFold } from "../../parts/inspect.js";
import { ScreenUsage, actionUsedBy } from "../../parts/inspect_folds.js";
import { InspectBody, InspectLayers } from "../../parts/inspect_layers.js";
import { ScreenInspect } from "../../parts/inspect_screen.js";
import { InspectFrameSelected } from "../../parts/inspect_selection.js";
import { DETAILS_INSTANCES } from "../../parts/instance_records.js";
import type { SelectionFrame } from "../../parts/instances.js";
import { DETAILS_LAYERS } from "../../parts/layer_screens.js";

import { EXPLORER_PAGES as E } from "./destinations.js";
import { CompactSavedProps } from "./props.js";

/**
 * Farewell, a former consumer of the Action that the removal branch removed,
 * in the affected list: it rendered one Action in each of its two Light
 * views, and its row opens its Removed state, which shows its previous
 * version.
 */
function removedConsumer(): UsageRow {
  return {
    direct: true,
    href: mockLink(E.explorerConsumer),
    id: "Farewell",
    instances: 1,
    key: "Farewell",
    removed: true,
    title: "Farewell",
    views: 2,
  };
}

/**
 * Inspect for the removed Compact on its parent's variant set, with its
 * frame selected: the frame holds the message of its missing current
 * version, so the Layers tree names that the view cannot be inspected; the
 * selected frame in the Selection section; Props, which shows Compact's
 * saved props read-only; and Usage. A removed variant keeps its own lists:
 * the consumers of the Action, and the screens that the change affects,
 * which keep Farewell, a removed former consumer. Removing a saved variant
 * changes no current consumer's render, so Welcome and Details stay out of
 * that list.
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
      <InspectFold name="props" title="Props">
        <CompactSavedProps />
      </InspectFold>
      <InspectFold count={actionUsedBy().length} name="usage" title="Usage">
        <UsageList affected={[removedConsumer()]} usedBy={actionUsedBy()} />
      </InspectFold>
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
 * list. Details supplies no props of its own, so Props waits too, or says
 * that props are unavailable. Its own usage has arrived while it waits;
 * without inspection metadata, the catalogue has not been checked.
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
      usage={waiting ? <ScreenUsage /> : <UsageStatus status="unchecked" />}
    />
  );
}
