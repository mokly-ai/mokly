import { mockLink } from "@mokly/mokly";

import { ComparisonEvidence } from "../../../../../../packages/ui/src/comparison-evidence/comparison-evidence.js";
import { EntryChanges } from "../../parts/changes.js";

import { TOUR_STEPS } from "./steps.js";

/**
 * The Changes section of the Example tour: one line for each step whose
 * screen the branch changed, whose title opens that screen. The lines stand
 * open under the heading, with no fold. A use case offers no compare mode,
 * because the comparison of each step stays on the step's screen.
 */
export function UseCaseChanges() {
  return (
    <EntryChanges
      details={
        <ComparisonEvidence
          changedSteps={TOUR_STEPS.filter(({ changed }) => changed).map(
            ({ name, screen, title }) => ({
              key: name,
              title,
              href: mockLink(screen),
            }),
          )}
          mark="data-workspace-evidence"
        />
      }
    />
  );
}
