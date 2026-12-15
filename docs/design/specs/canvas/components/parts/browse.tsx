import { COMPONENT_IDENTITIES } from "../../parts/component_identity.js";
import { InspectFrames } from "../../parts/inspect.js";
import { DetailsBrowse } from "../../parts/inspect_details.js";
import { ComponentHead, SET_FILTER } from "../../parts/inspect_sets.js";
import { InspectVariants } from "../../parts/inspect_variants.js";

import { CHANGED_DEFAULT, REMOVED_COMPACT } from "./branch.js";
import { EXPLORER_PAGES as E } from "./destinations.js";
import type { InspectionState } from "./inspect_states.js";

/**
 * Browse for the Action's saved variant Default on the Action branch, with
 * its Light frame selected: the Action's head with Default's path and its
 * Changed status, the Action itself and its saved variants, each with its
 * changed mark, Default checked, and the eight frames. The Action renders no
 * registered component, so Highlight components is unavailable.
 */
export function DefaultBrowse() {
  return (
    <>
      <ComponentHead
        component={COMPONENT_IDENTITIES.action}
        entry={CHANGED_DEFAULT}
      />
      <InspectVariants
        variants={[
          { label: COMPONENT_IDENTITIES.action.title, changed: true },
          {
            label: "Default",
            changed: true,
            current: true,
            to: E.explorerUsageBrowse,
          },
          { label: "Disabled", changed: true },
          { label: "Secondary", changed: true },
        ]}
      />
      <InspectFrames
        count={8}
        filter={{ ...SET_FILTER, unavailable: "empty" }}
      />
    </>
  );
}

/**
 * Browse for the removed Compact on its parent's variant set, with its frame
 * selected: the Action's head with Compact's path and its Removed status,
 * the Action itself and its current variants with Compact checked after
 * them, and the ten frames.
 */
export function RemovedBrowse() {
  return (
    <>
      <ComponentHead
        component={COMPONENT_IDENTITIES.action}
        entry={REMOVED_COMPACT}
      />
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
        filter={{ ...SET_FILTER, unavailable: "empty" }}
      />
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
