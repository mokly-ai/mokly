import { cloneElement, type ComponentProps } from "react";

import { ComparisonDetails } from "../../../../../packages/ui/src/changes-section/changes-section.js";
import { ComparisonEvidence } from "../../../../../packages/ui/src/comparison-evidence/comparison-evidence.js";

/**
 * The shipped fold of the comparison details around the shipped evidence,
 * whose head counts the changed files that the evidence lists. The fold is a
 * native disclosure that starts closed. An artboard whose own subject is the
 * details draws it open, as after a press on its head.
 */
export function ComparisonFold({
  open = false,
  ...evidence
}: ComponentProps<typeof ComparisonEvidence> & {
  /** Whether the artboard draws the fold open. */
  open?: boolean | undefined;
}) {
  const fold = ComparisonDetails({
    children: <ComparisonEvidence {...evidence} />,
    files: evidence.files?.stylesheets.length,
  });
  return open ? cloneElement(fold, { open: true }) : fold;
}
