import { COMPONENT_IDENTITIES } from "../../parts/component_identity.js";
import { InspectFrames } from "../../parts/inspect.js";
import { DetailsBrowse } from "../../parts/inspect_details.js";
import { ComponentHead, SET_FILTER } from "../../parts/inspect_sets.js";
import { InspectVariants } from "../../parts/inspect_variants.js";

import { CHANGED_DEFAULT, REMOVED_COMPACT } from "./branch.js";
import {
  DefaultChanges,
  RemovedChanges,
  type CompactMode,
  type DefaultMode,
  type SetComparison,
} from "./changes.js";
import { EXPLORER_PAGES as E } from "./destinations.js";
import type { InspectionState } from "./inspect_states.js";
import {
  DefaultUsedBy,
  PENDING_DETAILS,
  RemovedUsedBy,
  type DefaultUsedByState,
} from "./used_by.js";

/**
 * Browse for the Action's saved variant Default on the Action branch: the
 * Action's head with Default's path and its Changed status, its Changes
 * section in Current unless the artboard shows another mode, the Action
 * itself and its saved variants, each with its changed mark, Default checked,
 * the eight frames, and the Action's consumers, which the panel opens
 * scrolled to where they are the artboard's subject. The Action renders no
 * registered component, so Highlight components is unavailable. While the
 * family file loads, or after its load failed, the head and Used by say so,
 * and the Changes section waits.
 */
export function DefaultBrowse({
  comparison = { mode: "current" },
  initial,
  state = "usage",
}: {
  comparison?: SetComparison<DefaultMode> | undefined;
  /** The panel opens scrolled to Used by. */
  initial?: "usage" | undefined;
  state?: DefaultUsedByState | undefined;
}) {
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
      {details === undefined ? <DefaultChanges {...comparison} /> : null}
      <InspectVariants
        variants={[
          { label: COMPONENT_IDENTITIES.action.title, changed: true },
          {
            label: "Default",
            changed: true,
            current: true,
            to: E.explorerUsage,
          },
          { label: "Disabled", changed: true },
          { label: "Secondary", changed: true },
        ]}
      />
      <InspectFrames
        count={8}
        filter={{
          ...SET_FILTER,
          unavailable:
            details !== undefined
              ? "loading"
              : comparison.mode === "current"
                ? "empty"
                : "comparison",
        }}
      />
      <div className={initial === "usage" ? "cv-initial" : undefined}>
        <DefaultUsedBy state={state} />
      </div>
    </>
  );
}

/**
 * Browse for the removed Compact on its parent's variant set: the Action's
 * head with Compact's path and its Removed status, its Changes section in
 * the shown mode, the Action itself and its current variants with Compact
 * checked after them, the ten frames, and the consumers that Compact keeps.
 */
export function RemovedBrowse(comparison: SetComparison<CompactMode>) {
  return (
    <>
      <ComponentHead
        component={COMPONENT_IDENTITIES.action}
        entry={REMOVED_COMPACT}
      />
      <RemovedChanges {...comparison} />
      <InspectVariants
        variants={[
          { label: COMPONENT_IDENTITIES.action.title },
          { label: "Default" },
          { label: "Disabled" },
          { label: "Secondary" },
          {
            label: "Compact · Removed",
            current: true,
            to: E.explorerRemovedBrowse,
          },
        ]}
      />
      <InspectFrames
        count={10}
        filter={{
          ...SET_FILTER,
          unavailable: comparison.mode === "current" ? "empty" : "comparison",
        }}
      />
      <RemovedUsedBy />
    </>
  );
}

/**
 * Browse for Details while its view's usage is not ready, opened scrolled to
 * the Frames section: Highlight components waits for the component preview,
 * or, without inspection metadata, says that component inspection is
 * unavailable, and stays disabled.
 */
export function InspectionBrowse({ state }: { state: InspectionState }) {
  return (
    <DetailsBrowse
      frames={{
        count: 4,
        filter: {
          viewports: true,
          mobile: true,
          desktop: true,
          light: true,
          dark: true,
          highlight: false,
          unavailable: state === "waiting" ? "loading" : "unavailable",
        },
      }}
      initial="frames"
    />
  );
}
