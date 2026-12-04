import { ExternalLink } from "../../../../../../packages/ui/src/external-link/external-link.js";

import type { ExternalLinkProps } from "./external-link.js";

/**
 * The shipped link that leaves the catalogue, with its external-link icon and
 * its new-tab label. A design link opens a design entry, so the link has no
 * address: a picture of itself that opens nothing and adds no keyboard stop.
 */
export function ExternalLinkView({ label }: ExternalLinkProps) {
  return <ExternalLink>{label}</ExternalLink>;
}
