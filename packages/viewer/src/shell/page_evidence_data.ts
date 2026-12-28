/** The change status of one page, and the stylesheet evidence of its Changes section. */

import type { EvidenceReasons } from "../review/types.js";
import { viewEvidenceReasons } from "../review/view_evidence.js";

import type { Catalogue } from "./catalogue.js";
import { publicEntryStatus } from "./public_workspace.js";
import type { EntryStatus } from "./view_status.js";

/** The comparison facts known for one current whole-document page. */
export interface PageComparisonEvidence {
  /** The status beside the page title; absent until Changes is ready. */
  status?: EntryStatus;
  /** The page's own changed files and examined exclusions, when it has any. */
  resources?: EvidenceReasons;
}

/**
 * Read a current page's facts from its published catalogue record. A page has
 * no views, so its one record is the whole evidence. A removed page, and
 * Changes that are not ready, have no facts.
 */
export function pageComparisonEvidence(
  catalogue: Catalogue,
  path: string,
): PageComparisonEvidence {
  const page = catalogue.publicModel.pages.find((item) => item.path === path);
  const status = page && publicEntryStatus(page);
  return status
    ? {
        status,
        ...(page.resourceEvidence
          ? { resources: viewEvidenceReasons(page.resourceEvidence) }
          : {}),
      }
    : {};
}
