/** Serializable, source-derived state shared by every delivery's inspector. */

import type { EntryChangeReason, InputChange, UsageRow } from "@mokly/model";

import type { ShellCatalogueComponent } from "../catalogue/scoped_types.js";
import type { GeneratedComponentView } from "../components/views.js";
import type { ComparedEntry, ViewResourceEvidence } from "../review/types.js";

import type { Catalogue } from "./catalogue.js";
import type { ShellContext } from "./context.js";
import { publicWorkspace } from "./public_workspace.js";
import type { EntryStatus, ViewStatesBySelection } from "./view_status.js";
import type { WorkspaceEntry } from "./workspace_entry.js";
import type { WorkspaceVariant } from "./workspace_variants.js";
import type { ChangedViewsBySelection } from "./workspace_views_data.js";

export type { EntryStatus } from "./view_status.js";
export type { WorkspaceVariant } from "./workspace_variants.js";
export interface WorkspaceData {
  /** False when the detail that carries this entry's Usage lists is absent. */
  usageComplete?: boolean;
  /** Selected views are waiting for the routed entry's detail. */
  viewUsagePending?: boolean;
  /** The exact routed entry whose chrome and lifecycle own this workspace. */
  entry: WorkspaceEntry;
  /** The component's record, or its parent component's for a variant route. */
  component?: ShellCatalogueComponent;
  components: readonly Pick<ShellCatalogueComponent, "path" | "title">[];
  views: readonly GeneratedComponentView[];
  /**
   * Canonically ordered changed views, keyed by saved-variant id for a
   * component and by the entry id for a screen.
   */
  changedViews: ChangedViewsBySelection;
  /**
   * Known review states keyed by saved-variant id for a component and by the
   * entry id for a screen. A missing key means the per-view state is unknown.
   */
  viewStates: ViewStatesBySelection;
  variants: readonly WorkspaceVariant[];
  usedBy: readonly UsageRow[];
  affected: readonly UsageRow[];
  status?: EntryStatus;
  /** Whether Changes lists the routed entry; absent until Changes is ready. */
  included?: boolean;
  /**
   * The routed entry's direct reasons from its detail, while Changes is
   * ready and includes it; a pure move has none.
   */
  reasons?: readonly EntryChangeReason[];
  /**
   * A shown view's entry-detail evidence keeps a retained rule or a resource
   * that a component owns.
   */
  componentRecords?: boolean;
  resourceEvidence?: readonly ViewResourceEvidence[];
  comparisons: boolean;
  comparisonEligible: boolean;
  /**
   * The routed entry's detail marks it comparison-eligible and names the
   * changed components that affect it, in or out of Changes. Each Unmodified
   * view whose usage holds one of them keeps its comparison.
   */
  affectedComparison: boolean;
  removed: boolean;
  relatedComponents: readonly { path: string; title: string }[];
  inputChanges: readonly InputChange[];
  /** The routed entry's comparison facts, while its detail carries ready views. */
  compared?: ComparedEntry;
}

/** What Highlight components reads of the routed entry, also of a use case. */
export interface InspectedEntry extends Pick<
  WorkspaceData,
  "components" | "removed" | "viewUsagePending"
> {
  entry: { path: string };
}

/** A shown view that Highlight components draws on. */
export interface InspectedView extends GeneratedComponentView {
  /** The step of a use case that shows the view of its screen. */
  step?: { index: number; screenPath: string };
}

/**
 * The routed entry's workspace, projected from the published index and the
 * route's held details. A current component variant uses its parent's detail
 * for Usage lists. Entry state and actual saved views stay independent of
 * Changes membership. Every catalogue of a delivery carries its published
 * records.
 */
export function workspaceData(
  catalogue: Catalogue,
  context: ShellContext,
  entry: WorkspaceData["entry"],
): WorkspaceData {
  const model = catalogue.publicModel;
  return publicWorkspace(
    catalogue,
    model,
    entry,
    context.comparisons ?? model.comparisonUrl !== null,
    context.snapshotId,
  );
}
