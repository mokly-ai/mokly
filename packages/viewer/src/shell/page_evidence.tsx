/**
 * The comparison details of a whole-document page's Changes section. This
 * container words the page's evidence, and `@mokly/ui/comparison-evidence`
 * renders it.
 */

import type { ReactNode } from "react";

import { ComparisonDetails } from "@mokly/ui/changes-section";
import { ComparisonEvidence } from "@mokly/ui/comparison-evidence";

import { stylesheetDetails } from "./evidence_details.js";
import type { PageComparisonEvidence } from "./page_evidence_data.js";

/**
 * A changed page's details: each changed CSS file with the page sentences,
 * then the stylesheets excluded, in the closed fold. A page has no compare
 * modes and consumes no components, so without a changed file it has nothing
 * to say, and no details.
 */
export function pageDetails(
  evidence: PageComparisonEvidence | undefined,
): ReactNode {
  if (evidence?.status !== "Changed" || !evidence.resources) return undefined;
  const styles = stylesheetDetails(
    evidence.resources.reasons ?? [],
    [evidence.resources],
    { kind: "page" },
  );
  if (!styles.files) return undefined;
  return (
    <ComparisonDetails files={styles.files.stylesheets.length}>
      <ComparisonEvidence mark="data-page-evidence" {...styles} />
    </ComparisonDetails>
  );
}
