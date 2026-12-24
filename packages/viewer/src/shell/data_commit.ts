/** Pure adoption of a new index and its details into the shell's state. */

import type { CatalogueReadModel, EntryDetailV6 } from "@mokly/model";

import {
  currentEntry,
  detailKey,
  type DetailRequest,
} from "../catalogue/detail_fences.js";
import {
  holdDetail,
  type HeldDetailFile,
  type HeldDetails,
} from "../catalogue/held_details.js";
import { keepEqualJson } from "../catalogue/json_values.js";
import { shellCatalogueModel } from "../catalogue/shell_model.js";

import { createCatalogue, type Catalogue } from "./catalogue.js";
import type { ComparisonMode } from "./comparison_presentation.js";
import { reuseDetailFile, reuseIndex } from "./data_reuse.js";
import { reconcileDisclosures } from "./disclosure_storage.js";
import { selectedEntry } from "./live_selection.js";
import {
  catalogueNavSections,
  defaultDisclosures,
  navigationFiltering,
  shareNavSections,
} from "./nav_model.js";
import { routeFromUrl, type ShellRoute } from "./routes.js";
import { hostRoute } from "./store_host_routes.js";
import type { ShellState } from "./store_state.js";
import { toRouteTarget } from "./target.js";

/** The installed index, the details it accepted, and their shell model. */
export interface ShellDataSnapshot {
  index: CatalogueReadModel;
  details: HeldDetails;
  catalogue: Catalogue;
}

/** Build the working catalogue of one index and its accepted details. */
export function dataSnapshot(
  index: CatalogueReadModel,
  details: HeldDetails,
): ShellDataSnapshot {
  return {
    index,
    details,
    catalogue: createCatalogue(shellCatalogueModel(index, details)),
  };
}

/** The first snapshot: an index and the details already held for it. */
export function initialSnapshot(
  index: CatalogueReadModel,
  details: readonly (readonly [DetailRequest, EntryDetailV6])[] = [],
): ShellDataSnapshot {
  return dataSnapshot(
    index,
    new Map(
      details.map(([request, detail]) => [
        detailKey(request),
        holdDetail(request, detail),
      ]),
    ),
  );
}

/** Add accepted details to an unchanged index. */
export function withDetails(
  snapshot: ShellDataSnapshot,
  accepted: readonly HeldDetailFile[],
): ShellDataSnapshot {
  const details = new Map(snapshot.details);
  for (const detail of accepted) details.set(detailKey(detail.request), detail);
  return withHeldDetails(snapshot, details);
}

/** Forget route details so their next load applies the installed index's fences. */
export function withoutDetails(
  snapshot: ShellDataSnapshot,
  keys: readonly string[],
): ShellDataSnapshot {
  const details = new Map(snapshot.details);
  for (const key of keys) details.delete(key);
  return withHeldDetails(snapshot, details);
}

function withHeldDetails(
  snapshot: ShellDataSnapshot,
  details: HeldDetails,
): ShellDataSnapshot {
  return {
    ...snapshot,
    details,
    catalogue: {
      ...snapshot.catalogue,
      publicModel: shellCatalogueModel(snapshot.index, details),
    },
  };
}

/**
 * Adopt a newer index with the details accepted against it. Held details of
 * an older revision are dropped, so navigation fetches them again; removed
 * entries' details stay while their generation stays the same.
 */
export function withIndex(
  snapshot: ShellDataSnapshot,
  received: CatalogueReadModel,
  accepted: readonly HeldDetailFile[],
): ShellDataSnapshot {
  const index = reuseIndex(snapshot.index, received);
  const details = new Map<string, HeldDetailFile>();
  for (const [key, detail] of snapshot.details) {
    const current =
      detail.revision === index.revision
        ? currentEntry(index, detail.request.path)
        : undefined;
    if (
      detail.revision === undefined
        ? snapshot.index.comparisonUrl === index.comparisonUrl &&
          index.removedEntries.some(
            (record) =>
              record.entry.path === detail.request.path &&
              record.snapshotId === detail.request.snapshotId &&
              record.entry.detailId === detail.detailId,
          )
        : current &&
          "detailId" in current &&
          current.detailId === detail.detailId
    )
      details.set(key, detail);
  }
  for (const detail of accepted) {
    const key = detailKey(detail.request);
    details.set(key, reuseDetailFile(snapshot.details.get(key), detail));
  }
  const catalogue = createCatalogue(
    shellCatalogueModel(index, details),
    snapshot.catalogue,
  );
  shareNavSections(catalogue, snapshot.catalogue);
  return { index, details, catalogue };
}

/**
 * Install the index of another source with the details accepted from it.
 * Nothing that the old source answered stays.
 */
export function sourceSnapshot(
  snapshot: ShellDataSnapshot,
  received: CatalogueReadModel,
  accepted: readonly HeldDetailFile[] = [],
): ShellDataSnapshot {
  const index = reuseIndex(snapshot.index, received);
  const details = new Map(
    accepted.map((detail) => [detailKey(detail.request), detail] as const),
  );
  const catalogue = createCatalogue(
    shellCatalogueModel(index, details),
    snapshot.catalogue,
  );
  shareNavSections(catalogue, snapshot.catalogue);
  return { index, details, catalogue };
}

/**
 * The state of a shell whose source changed: the binding that a live source
 * keeps for its host selection, the routed record of the new catalogue, and
 * the shown compare mode, which opens again when the entry still has it.
 */
export function shellStateForSource(
  state: ShellState,
  catalogue: Catalogue,
  live: boolean,
  comparison: ComparisonMode,
): ShellState {
  const { liveSelectionRequest, ...kept } = state;
  const resumed =
    comparison === "current"
      ? kept
      : { ...kept, comparisonIntent: true, resumedComparison: comparison };
  return shellStateWithCatalogue(
    live
      ? {
          ...resumed,
          liveSelectionRequest:
            liveSelectionRequest ?? selectedEntry(state.selection),
        }
      : resumed,
    catalogue,
  );
}

/**
 * Rebind the routed record and reconcile the disclosures after the catalogue
 * changed in place. A routed entry the catalogue no longer lists becomes the
 * missing state and keeps its URL, and a missing route shows its entry again
 * once the catalogue lists it; surviving disclosure choices stay.
 */
export function shellStateWithCatalogue(
  state: ShellState,
  catalogue: Catalogue,
): ShellState {
  const route = state.liveSelectionRequest
    ? reboundHostRoute(state, catalogue)
    : reboundRoute(state.route, catalogue);
  const sections = catalogueNavSections(catalogue);
  const activeId =
    route.view.kind === "target" ? route.view.target.entry.path : undefined;
  const defaults = defaultDisclosures(sections, activeId);
  const disclosures = keepEqualJson(
    state.disclosures,
    reconcileDisclosures(
      defaults,
      state.disclosures,
      navigationFiltering(state.selection) ? "open" : "default",
    ),
  );
  const filterBaseline = state.filterBaseline
    ? keepEqualJson(
        state.filterBaseline,
        reconcileDisclosures(defaults, state.filterBaseline, "default"),
      )
    : undefined;
  const status = catalogue.publicModel.changesStatus;
  const changesStatus = status && status !== "disabled" ? status : undefined;
  if (
    route === state.route &&
    disclosures === state.disclosures &&
    filterBaseline === state.filterBaseline &&
    changesStatus === state.changesStatus
  )
    return state;
  return {
    ...state,
    route,
    disclosures,
    filterBaseline,
    changesStatus,
  };
}

function reboundHostRoute(state: ShellState, catalogue: Catalogue): ShellRoute {
  const { route } = state;
  const previous = route.view;
  const resolved = hostRoute(catalogue, state.selection, route.fragment, true);
  if (
    route.snapshot === resolved.snapshot &&
    ((previous.kind === "home" && resolved.view.kind === "home") ||
      (previous.kind === "missing" &&
        resolved.view.kind === "missing" &&
        previous.requested === resolved.view.requested) ||
      (previous.kind === "target" &&
        resolved.view.kind === "target" &&
        previous.target.entry === resolved.view.target.entry))
  )
    return route;
  const { snapshot: _oldSnapshot, ...location } = route;
  return { ...location, ...resolved };
}

function reboundRoute(route: ShellRoute, catalogue: Catalogue): ShellRoute {
  if (route.view.kind === "missing") {
    // The kept URL resolves again under the page-load rules.
    const url = new URL(
      `/${route.view.requested}`,
      "https://catalogue.invalid",
    );
    if (route.snapshot) url.searchParams.set("snapshot", route.snapshot);
    const resolved = routeFromUrl(catalogue, url);
    return resolved.view.kind === "target"
      ? { ...route, view: resolved.view }
      : route;
  }
  if (route.view.kind !== "target") return route;
  const previous = route.view.target.entry;
  const entry = route.snapshot
    ? catalogue.removedEntries.find(
        (record) =>
          record.entry.path === previous.path &&
          record.entry.kind === previous.kind &&
          record.snapshotId === route.snapshot,
      )?.entry
    : catalogue.byPath.get(previous.path);
  if (entry === previous) return route;
  const target = entry && toRouteTarget(entry);
  return target && entry.path === previous.path && entry.kind === previous.kind
    ? { ...route, view: { kind: "target", target } }
    : {
        ...route,
        view: { kind: "missing", requested: `view/${previous.path}/` },
      };
}
