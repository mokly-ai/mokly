import {
  UsageList,
  type UsageRow,
} from "../../../../../../../packages/ui/src/usage-list/usage-list.js";
import {
  PendingProps,
  PendingUsage,
  type PendingDetails,
} from "../../loading/parts/details.js";
import { COMPONENT_IDENTITIES } from "../../parts/component_identity.js";
import type { CanvasFrameSpec } from "../../parts/frames.js";
import { InspectFold } from "../../parts/inspect.js";
import {
  actionUsedBy,
  instancesOf,
  usageConsumer,
} from "../../parts/inspect_folds.js";
import { InspectBody, InspectLayers } from "../../parts/inspect_layers.js";
import { InspectFrameSelected } from "../../parts/inspect_selection.js";
import {
  DETAILS_INSTANCES,
  WELCOME_INSTANCES,
} from "../../parts/instance_records.js";
import { ACTION_LAYERS } from "../../parts/layer_components.js";

import { EXPLORER_PAGES as E } from "./destinations.js";
import { DEFAULT_FIELD_COUNT, DefaultControls } from "./props.js";

/**
 * The screens that the Action branch's change affects, each opening its own
 * Side by side comparison. The contract lists affected screens, so the
 * Toolbar, a component, appears under Used by alone.
 */
function affectedScreens(): UsageRow[] {
  const action = COMPONENT_IDENTITIES.action.title;
  return [
    usageConsumer(
      "Welcome",
      E.explorerAffected,
      instancesOf(WELCOME_INSTANCES, action),
    ),
    usageConsumer(
      "Details",
      E.explorerAffectedDetails,
      instancesOf(DETAILS_INSTANCES, action),
    ),
  ];
}

/**
 * What a state of Default's Inspect shows: its usage, the route's details
 * while its parent's detail loads or after that load failed, or the panel
 * scrolled to Props, which edits Default, with Usage folded.
 */
export type DefaultInspectState = "failed" | "loading" | "props" | "usage";

/**
 * The route's details in each state that waits for the parent's detail:
 * Default's own detail arrived, and Try again loads the parent's again,
 * which shows them loading.
 */
export const PENDING_DETAILS = {
  loading: { status: "loading" },
  failed: { status: "failed", retry: E.explorerUsageLoading },
} as const satisfies Record<PendingDetails["status"], PendingDetails>;

/**
 * Inspect for the Action's saved variant Default on the Action branch, with
 * its Light frame selected, and on a phone its frame of the appearance's
 * scheme: the Layers tree of that frame, the selected frame, Props, and
 * Usage. Inspect shows the current frames whatever mode the Changes tab
 * holds, so Props edits Default, also while Overlay stays chosen there.
 * Usage holds the Action's own lists, Used by and the affected screens, from
 * the parent's detail. A current variant waits for its own detail and its
 * parent's, so until both arrive Props and Usage wait without counts, and no
 * frame mounts, so the tree waits for the component preview. After the
 * parent's load failed, Props and Usage say so, and each Try again loads it
 * again. A leaf component renders no registered component, so its tree
 * lists elements alone.
 */
export function DefaultInspect({
  frame,
  state,
}: {
  /** Default's selected frame. */
  frame: CanvasFrameSpec;
  state: DefaultInspectState;
}) {
  const atProps = state === "props";
  const details =
    state === "failed" || state === "loading"
      ? PENDING_DETAILS[state]
      : undefined;
  return (
    <InspectBody
      layers={
        <InspectLayers
          frames={[frame]}
          nodes={ACTION_LAYERS.default}
          status={details === undefined ? "elements" : "waiting"}
        />
      }
    >
      <InspectFrameSelected frame={frame} variant="Default" />
      <InspectFold
        count={details === undefined ? DEFAULT_FIELD_COUNT : undefined}
        initial={atProps}
        name="props"
        open
        title="Props"
      >
        <DefaultProps details={details} />
      </InspectFold>
      <InspectFold
        count={details === undefined ? actionUsedBy().length : undefined}
        initial={!atProps}
        name="usage"
        open={!atProps}
        title="Usage"
      >
        {details === undefined ? (
          <UsageList affected={affectedScreens()} usedBy={actionUsedBy()} />
        ) : (
          <PendingUsage details={details} />
        )}
      </InspectFold>
    </InspectBody>
  );
}

/**
 * Default's Props: its edit form, or the shipped status while the route's
 * details are pending.
 */
function DefaultProps({ details }: { details: PendingDetails | undefined }) {
  return details === undefined ? (
    <DefaultControls />
  ) : (
    <PendingProps details={details} />
  );
}
