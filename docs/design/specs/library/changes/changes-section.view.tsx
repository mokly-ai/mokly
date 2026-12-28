import { ChangesSection } from "../../../../../packages/ui/src/changes-section/changes-section.js";

import type { ChangesSectionProps } from "./changes-section.js";

/**
 * The shipped Changes section: its heading, the host's content, the compare
 * modes, and the comparison details, in that order. An absent part draws
 * nothing.
 */
export function ChangesSectionView({
  details,
  host,
  modes,
}: ChangesSectionProps) {
  return <ChangesSection details={details} modes={modes} slot={host} />;
}
