import { mockLink } from "@mokly/mokly";

import { PropsStatus } from "../../../../../../packages/ui/src/props-panel/props-panel.js";
import { TextButton } from "../../../../../../packages/ui/src/text-button/text-button.js";
import { UsageStatus } from "../../../../../../packages/ui/src/usage-list/usage-list.js";
import { CONTROLS_COPY } from "../../../components/controls/parts/copy.js";
import type { CanvasDestination } from "../../parts/destinations.js";

/**
 * The route's details while the stage, Browse's head, a component's Used by,
 * and Props wait for them: they load, or a load failed, and Try again opens
 * the artboard that shows them loading again, where one does.
 */
export type PendingDetails =
  | { status: "loading" }
  | { status: "failed"; retry?: CanvasDestination | undefined };

/** The route's details after their load failed, which replaces the section. */
export type FailedDetails = Extract<PendingDetails, { status: "failed" }>;

/** The address of Try again after a failed load; a load in flight has none. */
export function retryHref(details: PendingDetails): string | undefined {
  return details.status === "failed" && details.retry !== undefined
    ? mockLink(details.retry)
    : undefined;
}

/**
 * The settled copy of the line that stands in Browse's head where the
 * description shows once the route's details arrive.
 */
const DESCRIPTION_COPY = {
  loading: "Loading description…",
  loadFailed: "Description couldn’t be loaded.",
} as const;

/**
 * The head's line in place of the description until the route's details,
 * which carry the description, arrive. It shows a status while they load, or
 * an error with Try again after a failed load. Where no artboard shows the
 * details loading again, Try again is a picture of itself.
 */
export function PendingDescription({ details }: { details: PendingDetails }) {
  if (details.status === "loading")
    return (
      <p className="cv-ins-desc" data-cv-head-status="loading" role="status">
        {DESCRIPTION_COPY.loading}
      </p>
    );
  const href = retryHref(details);
  return (
    <div className="cv-ins-desc" data-cv-head-status="failed">
      <p role="alert">{DESCRIPTION_COPY.loadFailed}</p>
      {href === undefined ? (
        <span className="mbk-text-button mbk-reset">{CONTROLS_COPY.retry}</span>
      ) : (
        <TextButton href={href}>{CONTROLS_COPY.retry}</TextButton>
      )}
    </div>
  );
}

/**
 * The shipped Props status until the route's details arrive: the fields wait
 * for the details, which alone carry their declared order. After a failed
 * load, Try again loads the details again.
 */
export function PendingProps({ details }: { details: PendingDetails }) {
  return (
    <PropsStatus
      retryHref={retryHref(details)}
      status={details.status}
      wording={{
        failed: CONTROLS_COPY.loadFailed,
        loading: CONTROLS_COPY.loading,
        retry: CONTROLS_COPY.retry,
      }}
    />
  );
}

/**
 * The shipped Used by status until the route's details arrive, with no count,
 * list, or empty state. After a failed load, Try again loads the details
 * again.
 */
export function PendingUsedBy({ details }: { details: PendingDetails }) {
  return <UsageStatus retryHref={retryHref(details)} status={details.status} />;
}
