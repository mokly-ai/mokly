/** Workspace values derived only from the validated public catalogue. */

import { resolveCatalogueSelection } from "../catalogue/entry_selection.js";
import { heldEntryDetail } from "../catalogue/held_details.js";
import type {
  ShellCatalogueComponent,
  ShellCatalogueReadModel,
  ShellCatalogueRoutedEntry,
} from "../catalogue/scoped_types.js";
import { isComponentVariant } from "../catalogue/variants.js";
import { generatedViews } from "../components/views.js";
import { keepsComponentRecord } from "../review/shared_impact.js";

import type { Catalogue } from "./catalogue.js";
import { publicComparedEntry } from "./public_compared.js";
import { shownReasons } from "./public_reasons.js";
import { publicParent, publicVariants } from "./public_variants.js";
import {
  publishedChangedViewsBySelection,
  publishedResourceEvidence,
  publishedViewStatesBySelection,
} from "./public_workspace_views.js";
import type {
  EntryStatus,
  WorkspaceData,
  WorkspaceVariant,
} from "./workspace_data.js";

const statuses = {
  added: "Added",
  changed: "Changed",
  removed: "Removed",
  unmodified: "Unmodified",
} as const;

/** The status beside a published entry's title, once its Changes are ready. */
export function publicEntryStatus(
  entry: ShellCatalogueRoutedEntry,
): EntryStatus | undefined {
  return entry.changes.status === "ready"
    ? statuses[entry.changes.kind]
    : undefined;
}

/**
 * A variant's status from its compared views, unless they show no change:
 * then its entry's change decides, so a metadata-only edit reads Changed and
 * a pure move Unmodified.
 */
function variantStatus(
  entry: ShellCatalogueComponent,
): EntryStatus | undefined {
  const compared =
    entry.comparison.status === "ready"
      ? statuses[entry.comparison.kind]
      : undefined;
  return compared === undefined || compared === "Unmodified"
    ? (publicEntryStatus(entry) ?? compared)
    : compared;
}

/**
 * The routed entry's workspace from the index and the route's held details.
 * Usage rows come from the detail that owns the two lists.
 * The detail's direct reasons reach Details before any comparison loads, when
 * Changes lists the entry.
 */
export function publicWorkspace(
  catalogue: Catalogue,
  model: ShellCatalogueReadModel,
  entry: WorkspaceData["entry"],
  comparisons = model.comparisonUrl !== null,
  snapshotId?: string,
): WorkspaceData {
  const selected = resolveCatalogueSelection(model, entry.path, snapshotId);
  // The route resolved `entry` in this catalogue, so the lookup finds its
  // record, of the same kind, joined with the held details.
  const original = (
    selected?.entry.kind === entry.kind ? selected.entry : undefined
  )!;
  const removed = model.removedEntries.some((item) => item.entry === original);
  const snapshot = selected?.snapshotId;
  const held =
    removed && snapshot === undefined
      ? undefined
      : heldEntryDetail(model.details, original, snapshot);
  const detail = held?.workspace;
  const workspace =
    !removed && original.kind === "component" && isComponentVariant(original)
      ? heldEntryDetail(model.details, { path: original.variantOf })?.workspace
      : detail;
  // A component parent, or the eligible parent of a variant, which the
  // lookup resolves only to a parent record.
  const component: ShellCatalogueComponent | undefined =
    original.kind === "component"
      ? isComponentVariant(original)
        ? publicParent(catalogue, model, original)
        : original
      : undefined;
  const orphanVariant =
    original.kind === "component" &&
    isComponentVariant(original) &&
    component === undefined;
  const parentRemoved = component
    ? model.removedEntries.some(({ entry }) => entry === component)
    : false;
  const rowSources: readonly ShellCatalogueComponent[] = component
    ? [component, ...publicVariants(catalogue, model, component, parentRemoved)]
    : orphanVariant
      ? [original]
      : [];
  const viewUsagePending = (
    original.kind === "screen" ? [original] : rowSources
  ).some((source) =>
    source.views.some((view) => view.usage.status === "omitted"),
  );
  const entryStatus = publicEntryStatus(original);
  const reasons = shownReasons(original, held?.reasons);
  const variants = rowSources.map((source) =>
    workspaceRow(model, source, parentRemoved),
  );
  const selectedVariant =
    entry.kind === "component"
      ? variants.find((variant) => variant.value.path === entry.path)
      : undefined;
  const workspaceStatus = selectedVariant?.status ?? entryStatus;
  const resourceEvidence = publishedResourceEvidence(original.views);
  const compared = publicComparedEntry(original, held);
  const componentRecords = original.views.some(
    (view) =>
      view.resourceEvidence !== undefined &&
      keepsComponentRecord(view.resourceEvidence),
  );
  return {
    entry: original,
    ...(component ? { component } : {}),
    components: namedComponents(model),
    views:
      component || orphanVariant
        ? variants.flatMap(({ value }) => generatedViews(value))
        : generatedViews(original),
    changedViews: publishedChangedViewsBySelection(
      component ?? original,
      rowSources,
    ),
    viewStates: publishedViewStatesBySelection(
      component ?? original,
      rowSources,
    ),
    variants,
    usedBy: workspace?.usedBy ?? [],
    affected: workspace?.affected ?? [],
    comparisons,
    comparisonEligible:
      detail?.comparisonEligible ??
      (original.kind === "screen"
        ? original.views.some(
            (view) =>
              view.comparison.status === "ready" && view.comparison.eligible,
          )
        : (selectedVariant?.comparisonEligible ?? false)),
    affectedComparison:
      original.changes.status === "ready" &&
      detail?.comparisonEligible === true &&
      detail.relatedComponents.length > 0,
    removed,
    relatedComponents: detail?.relatedComponents ?? [],
    inputChanges: detail?.inputChanges ?? [],
    ...(workspace ? {} : { usageComplete: false }),
    ...(viewUsagePending ? { viewUsagePending: true } : {}),
    ...(workspaceStatus ? { status: workspaceStatus } : {}),
    ...(original.changes.status === "ready"
      ? { included: original.changes.included }
      : {}),
    ...(reasons ? { reasons } : {}),
    ...(componentRecords ? { componentRecords } : {}),
    ...(resourceEvidence.length ? { resourceEvidence } : {}),
    ...(compared ? { compared } : {}),
  };
}

/** The title of each current and removed component that is no saved variant. */
export function namedComponents(
  model: ShellCatalogueReadModel,
): WorkspaceData["components"] {
  return [
    ...model.components,
    ...model.removedEntries.flatMap(({ entry }) =>
      entry.kind === "component" ? [entry] : [],
    ),
  ]
    .filter((candidate) => !isComponentVariant(candidate))
    .map(({ path, title }) => ({ path, title }));
}

function workspaceRow(
  model: ShellCatalogueReadModel,
  source: ShellCatalogueComponent,
  parentRemoved: boolean,
): WorkspaceVariant {
  const record = model.removedEntries.find(
    ({ entry: candidate }) => candidate === source,
  );
  const shown = variantStatus(source);
  const removed = parentRemoved || record !== undefined;
  const basePath = removed
    ? undefined
    : heldEntryDetail(model.details, source)?.before?.path;
  return {
    value: source,
    removed,
    comparisonEligible:
      source.comparison.status === "ready" && source.comparison.eligible,
    ...(basePath === undefined ? {} : { basePath }),
    ...(record?.snapshotId ? { snapshotId: record.snapshotId } : {}),
    ...(shown ? { status: shown } : {}),
  };
}
