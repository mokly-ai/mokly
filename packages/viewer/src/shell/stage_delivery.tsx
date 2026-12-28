/**
 * The stage after one route detail failed, in place of the section, which
 * `@mokly/ui/preview-state` draws. While the details load, the stage shows
 * the section from the index, so it has no state of its own.
 */

import type { CatalogueRecord } from "@mokly/model";
import { StageFailure } from "@mokly/ui/preview-state";

import type { DetailDelivery } from "./data_requests.js";
import type { RetryFocus } from "./retry_focus.js";

const NOUNS: Readonly<Record<CatalogueRecord["kind"], string>> = {
  component: "component",
  document: "document",
  page: "page",
  screen: "screen",
  "use-case": "user flow",
};

/**
 * A failed detail names the entry and offers one retry. After Try again,
 * the section shows again, and its first frame takes focus.
 */
export function StageDelivery({
  delivery,
  focus,
  kind,
}: {
  delivery: Extract<DetailDelivery, { status: "failed" }>;
  focus: RetryFocus;
  kind: CatalogueRecord["kind"];
}) {
  return (
    <StageFailure noun={NOUNS[kind]} onRetry={focus.retry(delivery.retry)} />
  );
}
