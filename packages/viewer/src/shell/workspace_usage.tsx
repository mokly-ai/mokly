/**
 * Present the usage rows of an entry detail. `@mokly/ui/usage-list` renders
 * the sections and their states.
 */

import type { UsageRow } from "@mokly/model";
import {
  UsageList,
  UsageStatus,
  type UsageRow as UiUsageRow,
} from "@mokly/ui/usage-list";

import { viewHref } from "../navigation/routes.js";

import type { DetailDelivery } from "./data_requests.js";
import { useRetryFocus } from "./retry_focus.js";
import type { WorkspaceData } from "./workspace_data.js";

/** The Usage sections: current uses, and the consumers a change affects. */
export type UsageSectionName = "affected" | "used-by";

/**
 * Build the routed consumer URL that selects the row's first instance. A
 * current Used by consumer names no view: its row stands for every view that
 * holds the instance, so the destination keeps the reader's viewport and
 * preview scheme. An affected consumer, and a removed one, name their recorded
 * view and open its side-by-side comparison when the consumer can be
 * compared, even when it has no Changes row.
 */
export function usageHref(
  row: UsageRow,
  section: UsageSectionName = "used-by",
): string {
  const recorded = section === "affected" || row.removed;
  const query = new URLSearchParams(
    recorded
      ? {
          viewport: row.viewport,
          scheme: row.colorScheme,
          instance: row.instanceKey,
        }
      : { instance: row.instanceKey },
  );
  if (row.comparisonEligible && recorded) query.set("comparison", "side");
  return `${viewHref(row.entryPath)}?${query}`;
}

/** Usage and affected-consumer sections for the inspector. */
export function WorkspaceUsage({
  data,
  delivery,
}: {
  data: Pick<WorkspaceData, "usedBy" | "affected" | "usageComplete">;
  delivery: DetailDelivery;
}) {
  // After Try again, focus moves to the loading status, then to the list.
  const focus = useRetryFocus();
  if (delivery.status !== "ready")
    return (
      <UsageStatus
        focusRef={focus.status}
        onRetry={
          delivery.status === "failed" ? focus.retry(delivery.retry) : undefined
        }
        status={delivery.status === "failed" ? "failed" : "loading"}
      />
    );
  if (data.usageComplete === false) return <UsageStatus status="unchecked" />;
  return (
    <UsageList
      affected={sectionRows(data.affected, "affected")}
      focusRef={focus.content}
      usedBy={sectionRows(data.usedBy, "used-by")}
    />
  );
}

/**
 * Present one section in detail order. The key uses the entry identity and
 * removal state so eligibility updates keep the link element and its focus.
 * Rows with the same identity get a number in section order.
 */
export function sectionRows(
  rows: readonly UsageRow[],
  section: UsageSectionName,
): UiUsageRow[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const identity = JSON.stringify([
      row.entryKind,
      row.entryPath,
      row.removed,
    ]);
    const repeat = seen.get(identity) ?? 0;
    seen.set(identity, repeat + 1);
    return {
      direct: row.direct,
      href: usageHref(row, section),
      id: JSON.stringify([row.entryPath, row.removed]),
      instances: row.instances,
      key: repeat ? `${identity}#${repeat}` : identity,
      removed: row.removed,
      title: row.title,
      views: row.views,
    };
  });
}
