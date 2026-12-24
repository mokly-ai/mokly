/**
 * The Changes section of the right panel's Browse tab. Under its heading it
 * lays out its parts in a fixed order: the host's slot, the compare modes,
 * and the comparison details. A screen's, a component's, and a page's
 * details stand in the closed `ComparisonDetails` fold, and a use case's
 * changed steps stand open. An absent part draws nothing, and an empty slot
 * takes no space. The host draws the section only for an entry that has
 * something to compare or to say.
 */

import type { ReactNode, Ref } from "react";

import { count } from "../count/count.js";
import { HostSlot, present } from "../embedded-layout/host-slot.js";
import { CanvasIcon } from "../icons/canvas-icons.js";
import { InspectSection } from "../inspect-panel/inspect-panel.js";

/**
 * The host slot is the `changesStart` container of `HostSlot`, which carries
 * no reset class, because its content stays the host's. The section draws no
 * container for an absent slot, and its stylesheet hides a container that
 * the host's own component leaves empty.
 */
export function ChangesSection({
  details,
  modes,
  slot,
  slotRef,
}: {
  /** The host's content under the heading. An empty slot takes no space. */
  slot?: ReactNode;
  /** Receives the slot's container, so the shell can tell host content apart. */
  slotRef?: Ref<HTMLDivElement> | undefined;
  /** The compare modes; absent for a use case, a page, or a document. */
  modes?: ReactNode;
  /** The comparison details, in their fold, or a use case's changed steps. */
  details?: ReactNode;
}) {
  return (
    <InspectSection label="Changes" name="changes">
      <div className="mbk-changes mbk-reset">
        {present(slot) ? (
          <HostSlot name="changesStart" ref={slotRef}>
            {slot}
          </HostSlot>
        ) : null}
        {present(modes) ? modes : null}
        {present(details) ? (
          <div className="mbk-changes-details mbk-reset">{details}</div>
        ) : null}
      </div>
    </InspectSection>
  );
}

/**
 * The fold of the comparison details: a native disclosure that starts closed,
 * whose summary counts the changed files where the details list any. It opens
 * and closes without a script, and it keeps its state while it stays mounted.
 */
export function ComparisonDetails({
  children,
  files = 0,
  open,
}: {
  /** The comparison details, such as a `ComparisonEvidence`. */
  children: ReactNode;
  /** How many changed files the details list. */
  files?: number | undefined;
  /** Whether the fold starts open, as a drawing of its details shows it. */
  open?: boolean | undefined;
}) {
  return (
    <details
      className="mbk-changes-fold mbk-reset"
      data-changes-details=""
      open={open}
    >
      <summary className="mbk-changes-fold-head mbk-reset">
        <CanvasIcon name="chevron" size={13} />
        Comparison details
        {files > 0 ? (
          <>
            {" "}
            <span className="mbk-changes-fold-count mbk-reset">
              {count(files, "file")}
            </span>
          </>
        ) : null}
      </summary>
      {children}
    </details>
  );
}
