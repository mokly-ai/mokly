import { PREVIOUS_PATHS } from "../../../parts/entry_paths.js";
import { reasonEvidence } from "../../../parts/reason_sentences.js";
import {
  EntryChanges,
  EntryModes,
  WorkspaceDetails,
} from "../../parts/changes.js";

import { OUTCOME_PAGES as O } from "./destinations.js";

/** The modes that an artboard shows of the moved Invoice. */
export type InvoiceMode = "current" | "overlay";

/** The artboard of the moved Invoice in each mode that one shows. */
export const INVOICE_MODES = {
  current: O.movedCurrent,
  overlay: O.moved,
} as const satisfies Record<InvoiceMode, string>;

/**
 * The Changes section of the moved Invoice, whose edits compare with the
 * version at its previous path: the compare modes in the shown mode, and the
 * comparison details, which list each compared frame's outcome in a loaded
 * comparison, then name its previous path as the earlier side before the
 * sentence of its reason. The modes that no artboard shows are pictures.
 */
export function InvoiceChanges({
  mode,
  outcomes,
}: {
  mode: InvoiceMode;
  /** The outcome line of each frame that Overlay compares. */
  outcomes?: readonly string[] | undefined;
}) {
  return (
    <EntryChanges
      modes={<EntryModes mode={mode} destinations={INVOICE_MODES} />}
      details={
        <WorkspaceDetails
          outcomes={outcomes}
          previousPath={PREVIOUS_PATHS.invoice}
          reasons={reasonEvidence(["material"])}
        />
      }
    />
  );
}
