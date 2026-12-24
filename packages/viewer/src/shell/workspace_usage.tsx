/**
 * The Used by section at the end of the Browse tab: the use cases that hold
 * a screen, which the index gives, and the usage rows of a component's entry
 * detail. `@mokly/ui/usage-list` renders the lists and their states.
 */

import type { UsageRow } from "@mokly/model";
import {
  UsageList,
  UsageStatus,
  type UsageRow as UiUsageRow,
} from "@mokly/ui/usage-list";

import type { ShellCatalogueUseCase } from "../catalogue/scoped_types.js";
import { viewHref } from "../navigation/routes.js";

import type { Catalogue } from "./catalogue.js";
import type { DetailDelivery } from "./data_requests.js";
import { useRetryFocus } from "./retry_focus.js";
import type { WorkspaceData } from "./workspace_data.js";

/** The lists of the section: current uses, and the consumers a change affects. */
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

/** The use cases whose ordered steps include the screen, as rows. */
export function useCaseRows(
  catalogue: Pick<Catalogue, "byPath">,
  entry: WorkspaceData["entry"],
): UiUsageRow[] {
  if (entry.kind !== "screen") return [];
  return entry.useCasePaths
    .map((path) => catalogue.byPath.get(path))
    .filter(
      (found): found is ShellCatalogueUseCase => found?.kind === "use-case",
    )
    .map((useCase) => ({
      href: viewHref(useCase.path),
      id: JSON.stringify([useCase.path, false]),
      key: JSON.stringify(["use-case", useCase.path, false]),
      kind: "use-case",
      removed: false,
      title: useCase.title,
    }));
}

/**
 * The use cases of a screen, or the consumers of a component and those that
 * its change affects. Only a component has recorded consumers, so a screen
 * waits for no detail, and a screen in no use case has no section.
 */
export function WorkspaceUsage({
  data,
  delivery,
  useCases,
}: {
  data: Pick<WorkspaceData, "usedBy" | "affected" | "usageComplete"> & {
    entry: Pick<WorkspaceData["entry"], "kind">;
  };
  delivery: DetailDelivery;
  useCases: readonly UiUsageRow[];
}) {
  // After Try again, focus moves to the loading status, then to the list.
  const focus = useRetryFocus();
  if (data.entry.kind === "screen")
    return useCases.length ? (
      <UsageList affected={[]} usedBy={useCases} />
    ) : null;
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
 * Present one list in detail order. The key uses the entry identity and
 * removal state so eligibility updates keep the link element and its focus.
 * Rows with the same identity get a number in section order.
 */
export function sectionRows(
  rows: readonly UsageRow[],
  section: UsageSectionName,
): (UiUsageRow & { href: string })[] {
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
      href: usageHref(row, section),
      id: JSON.stringify([row.entryPath, row.removed]),
      key: repeat ? `${identity}#${repeat}` : identity,
      kind: row.entryKind,
      removed: row.removed,
      title: row.title,
      use: { direct: row.direct, instances: row.instances },
    };
  });
}
