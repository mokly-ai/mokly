/**
 * The comparison details of a use case's Changes section, under the
 * [comparison details design](../../../../docs/protocol/mokly-component-workspace-design.md#comparison-details):
 * one `Changed step:` line for each step whose screen changed.
 * `@mokly/ui/comparison-evidence` renders them.
 */

import type { ReactNode } from "react";

import { ComparisonEvidence } from "@mokly/ui/comparison-evidence";

import { heldEntryDetail } from "../catalogue/held_details.js";
import type { ShellCatalogueUseCase } from "../catalogue/scoped_types.js";

import type { Catalogue } from "./catalogue.js";
import { changedSteps } from "./changed_steps.js";
import { shownReasons } from "./public_reasons.js";

/**
 * A current use case's changed steps from its held detail, which the route
 * requests, or no details until the detail arrives and for a use case without
 * a changed step.
 */
export function useCaseDetails(
  catalogue: Catalogue,
  entry: ShellCatalogueUseCase,
): ReactNode {
  const held = heldEntryDetail(catalogue.publicModel.details, entry, undefined);
  const steps = changedSteps(
    entry.steps,
    shownReasons(entry, held?.reasons),
    catalogue.publicModel.screens,
  );
  return steps.length > 0 ? (
    <ComparisonEvidence changedSteps={steps} mark="data-workspace-evidence" />
  ) : undefined;
}
