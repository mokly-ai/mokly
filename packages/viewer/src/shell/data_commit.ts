/** Pure adoption of a new index and its details into the shell's state. */

import type { CatalogueReadModel, EntryDetailV4 } from "@mokly/model";

import {
  currentEntry,
  detailKey,
  type DetailRequest,
} from "../catalogue/detail_fences.js";
import { keepEqualJson } from "../catalogue/json_values.js";
import {
  shellCatalogueModel,
  type HeldDetails,
} from "../catalogue/shell_model.js";

import { createCatalogue, type Catalogue } from "./catalogue.js";
import { reuseDetail, reuseIndex } from "./data_reuse.js";
import { reconcileDisclosures } from "./disclosure_storage.js";
import {
  catalogueNavSections,
  defaultDisclosures,
  navigationFiltering,
  shareNavSections,
} from "./nav_model.js";
import { routeFromUrl, type ShellRoute } from "./routes.js";
import { hostRoute, withHostSnapshot } from "./store_host_routes.js";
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
  details: readonly (readonly [DetailRequest, EntryDetailV4])[] = [],
): ShellDataSnapshot {
  return dataSnapshot(
    index,
    new Map(details.map(([request, detail]) => [detailKey(request), detail])),
  );
}

/** Add accepted details to an unchanged index. */
export function withDetails(
  snapshot: ShellDataSnapshot,
  accepted: readonly (readonly [DetailRequest, EntryDetailV4])[],
): ShellDataSnapshot {
  const details = new Map(snapshot.details);
  for (const [request, detail] of accepted)
    details.set(detailKey(request), detail);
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
  accepted: readonly (readonly [DetailRequest, EntryDetailV4])[],
): ShellDataSnapshot {
  const index = reuseIndex(snapshot.index, received);
  const details = new Map<string, EntryDetailV4>();
  for (const [key, detail] of snapshot.details)
    if (
      detail.revision === undefined
        ? snapshot.index.comparisonUrl === index.comparisonUrl &&
          index.removedEntries.some(
            (record) =>
              record.entry.path === detail.entry.path &&
              record.snapshotId === detail.entry.snapshotId &&
              record.entry.detailId === detail.detailId,
          )
        : detail.revision === index.revision &&
          currentEntry(index, detail.entry.path)?.detailId === detail.detailId
    )
      details.set(key, detail);
  for (const [request, detail] of accepted) {
    const key = detailKey(request);
    details.set(key, reuseDetail(snapshot.details.get(key), detail));
  }
  const catalogue = createCatalogue(
    shellCatalogueModel(index, details),
    snapshot.catalogue,
  );
  shareNavSections(catalogue, snapshot.catalogue);
  return { index, details, catalogue };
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
  liveHost = false,
): ShellState {
  const route = liveHost
    ? reboundHostRoute(state.route, catalogue)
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
    selection: liveHost
      ? withHostSnapshot(state.selection, route.snapshot)
      : state.selection,
    disclosures,
    filterBaseline,
    changesStatus,
  };
}

function reboundHostRoute(route: ShellRoute, catalogue: Catalogue): ShellRoute {
  const previous = route.view;
  const screenPath =
    previous.kind === "target"
      ? previous.target.entry.path
      : previous.kind === "missing"
        ? previous.entryPath
        : undefined;
  if (screenPath === undefined) return reboundRoute(route, catalogue);
  const resolved = hostRoute(
    catalogue,
    {
      screenPath,
      ...(route.snapshot === undefined ? {} : { snapshotId: route.snapshot }),
    },
    route.fragment,
    true,
  );
  if (
    (previous.kind === "missing" && resolved.view.kind === "missing") ||
    (previous.kind === "target" &&
      resolved.view.kind === "target" &&
      previous.target.entry === resolved.view.target.entry)
  )
    return route;
  return {
    ...route,
    view: resolved.view,
    ...(resolved.snapshot ? { snapshot: resolved.snapshot } : {}),
  };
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
