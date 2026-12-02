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
import type { CanvasDestination } from "../../parts/destinations.js";
import type { CanvasFrameSpec } from "../../parts/frames.js";
import { InspectFold, InspectFrames } from "../../parts/inspect.js";
import {
  actionUsedBy,
  instancesOf,
  usageConsumer,
} from "../../parts/inspect_folds.js";
import { InspectFrameSelected } from "../../parts/inspect_selection.js";
import { ComponentHead, SET_FILTER } from "../../parts/inspect_sets.js";
import { InspectVariants } from "../../parts/inspect_variants.js";
import {
  DETAILS_INSTANCES,
  WELCOME_INSTANCES,
} from "../../parts/instance_records.js";

import { CHANGED_DEFAULT } from "./branch.js";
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
 * What a state of Default's Inspect shows: its usage, the family file of the
 * Action and its variants while it loads or after its load failed, or the
 * panel scrolled to Props, which edits Default, with Usage folded.
 */
export type DefaultInspectState = "failed" | "loading" | "props" | "usage";

/**
 * The family file in each state that waits for it: one file holds the Action
 * and its variants, so Default's page waits for that file alone. Try again
 * loads it again, which shows it loading.
 */
export const PENDING_DETAILS = {
  loading: { status: "loading" },
  failed: { status: "failed", retry: E.explorerUsageLoading },
} as const satisfies Record<PendingDetails["status"], PendingDetails>;

/**
 * Inspect for the Action's saved variant Default on the Action branch, with
 * its Light frame selected, and on a phone its frame of the appearance's
 * scheme: the Action's head with Default's path and its Changed status, the
 * Action itself and its saved variants with Default checked, the eight
 * frames, and the selected frame. Inspect shows the current frames whatever
 * mode the Changes tab holds, so Props edits Default and Highlight components
 * says that the Action renders no registered component, also while Overlay
 * stays chosen there. Usage holds the Action's own lists, Used by
 * and the affected screens, which the family file holds. Until that file
 * arrives, the head holds its state in place of the description, Props and
 * Usage wait without counts, and no frame mounts, so Highlight components
 * waits for the component preview. After its load failed, the head, Props
 * and Usage say so, and each Try again loads it again. A leaf component has
 * no nested components.
 */
export function DefaultInspect({
  design,
  frame,
  state,
}: {
  /** The artboard that renders this Inspect. */
  design: CanvasDestination;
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
    <>
      <ComponentHead
        component={COMPONENT_IDENTITIES.action}
        details={details}
        entry={CHANGED_DEFAULT}
      />
      <InspectVariants
        variants={[
          { label: COMPONENT_IDENTITIES.action.title, changed: true },
          { label: "Default", changed: true, current: true, to: design },
          { label: "Disabled", changed: true },
          { label: "Secondary", changed: true },
        ]}
      />
      <InspectFrames
        count={8}
        filter={{
          ...SET_FILTER,
          unavailable: details === undefined ? "empty" : "loading",
        }}
      />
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
    </>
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
