/**
 * The Changes section of the right panel's Browse tab for any entry, under
 * the
 * [Changes section](../../../../docs/protocol/mokly-changes-controls.md#changes-section):
 * the host's `changesStart` content, then the compare modes and the
 * comparison details that the caller gives. The caller draws the section only
 * for an entry that has something to compare or to say. This container reads
 * the slot; `@mokly/ui/changes-section` lays out the parts in their order.
 */

import type { ReactNode } from "react";

import { ChangesSection } from "@mokly/ui/changes-section";

import { useChangesStart } from "./changes_start.js";
import { useShellRoot } from "./root_context.js";

/**
 * The host's slot registers its container, so the shell leaves the host's
 * content alone.
 */
export function EntryChangesSection({
  details,
  modes,
}: {
  /** The comparison details, in their fold, or a use case's changed steps. */
  details: ReactNode;
  /** The compare modes; absent for an entry that offers none. */
  modes?: ReactNode;
}) {
  const slot = useChangesStart();
  const slotRef = useShellRoot()?.elements.slots.ref("changesStart");
  return (
    <ChangesSection
      details={details}
      modes={modes}
      slot={slot}
      slotRef={slotRef}
    />
  );
}
