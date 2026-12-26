import { ComparisonFold } from "../../../library/changes/comparison_fold.js";
import {
  EntryChanges,
  EntryModes,
  WorkspaceDetails,
} from "../../parts/changes.js";
import type { CompareMode } from "../../parts/changes_sketches.js";
import type { CanvasDestination } from "../../parts/destinations.js";

import { PAGE_FILES, type EvidenceFacts } from "./evidence.js";

/** The modes that the restyled Welcome's artboards show. */
export type StylesMode = Extract<CompareMode, "current" | "side-by-side">;

/**
 * The Changes section of Welcome on a styles branch: the compare modes in the
 * shown mode, and the comparison
 * details, drawn open, because they are the artboard's subject, which list
 * each compared frame's outcome in a loaded comparison. Welcome's only reason
 * is the changed stylesheet, which reads only through the files, so no reason
 * sentence leads them. No artboard shows Welcome in another mode with the
 * same catalogue filter, so the other modes are pictures. The
 * panel opens scrolled to the section.
 */
export function StylesChanges({
  design,
  facts,
  mode,
  outcomes,
}: {
  /** The artboard that renders the section. */
  design: CanvasDestination;
  facts: EvidenceFacts;
  mode: StylesMode;
  /** The outcome line of each compared frame, in a mode other than Current. */
  outcomes?: readonly string[] | undefined;
}) {
  return (
    <EntryChanges
      initial
      modes={
        <EntryModes
          mode={mode}
          destinations={
            mode === "current"
              ? { current: design }
              : { "side-by-side": design }
          }
        />
      }
      details={<WorkspaceDetails {...facts} open outcomes={outcomes} />}
    />
  );
}

/**
 * The Changes section of the Getting started page: the comparison details
 * alone, because a whole-document page has no compare modes. Its reasons are
 * its changed stylesheets, which read only through the files, each with the
 * page's outcomes. The artboard draws the details open, because they are its
 * subject.
 */
export function PageChanges() {
  return (
    <EntryChanges
      details={
        <ComparisonFold files={PAGE_FILES} mark="data-page-evidence" open />
      }
    />
  );
}
