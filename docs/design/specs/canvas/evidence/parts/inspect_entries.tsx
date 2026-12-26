import type { ReactNode } from "react";

import { MetaRow } from "../../../parts/metadata_row.js";
import { COMPONENT_IDENTITIES } from "../../parts/component_identity.js";
import { CANVAS_ENTRIES, type CanvasEntry } from "../../parts/entries.js";
import { InspectFrames, InspectHead } from "../../parts/inspect.js";
import { ComponentHead, SET_FILTER } from "../../parts/inspect_sets.js";
import { ActionUsedBy } from "../../parts/inspect_used_by.js";
import { InspectVariants } from "../../parts/inspect_variants.js";

import { EVIDENCE_ENTRIES } from "./branches.js";

/**
 * Browse for the unmodified Action on its stylesheet branch, as its variant
 * set: its head, the Action itself and its saved variants, its eight frames,
 * and its consumers. No artboard of this branch shows a variant chosen, so
 * the variants are pictures. A leaf renders no registered component, so
 * Highlight components is unavailable.
 */
export function ActionExcludedBrowse() {
  return (
    <>
      <ComponentHead
        component={COMPONENT_IDENTITIES.action}
        entry={CANVAS_ENTRIES.action}
      />
      <InspectVariants
        variants={[
          { label: COMPONENT_IDENTITIES.action.title },
          { label: "Default" },
          { label: "Disabled" },
          { label: "Secondary" },
        ]}
      />
      <InspectFrames
        count={8}
        filter={{ ...SET_FILTER, unavailable: "empty" }}
      />
      <ActionUsedBy />
    </>
  );
}

/**
 * Browse for the Getting started page: its head, with its change status
 * beside its title where the branch changed it, and its Changes section
 * where changed CSS files reach it. The page has no Inspect.
 */
export function PageBrowse({
  changes,
  entry = EVIDENCE_ENTRIES.page,
}: {
  /** The Changes section, where the page lists changed CSS files. */
  changes?: ReactNode;
  /** The page as the depicted branch lists it, changed by default. */
  entry?: CanvasEntry | undefined;
}) {
  return (
    <>
      <InspectHead
        description="A handbook to accompany the example screens."
        entry={entry}
        rows={
          <MetaRow name="tags" label="Tags">
            documents
          </MetaRow>
        }
        source="specs/catalogue.tsx"
      />
      {changes}
    </>
  );
}
