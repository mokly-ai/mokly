/** Plan the detail files a route needs and project their delivery state. */

import type { CatalogueReadModel } from "@mokly/model";

import {
  currentEntry,
  detailKey,
  entryDetailRequest,
  type DetailRequest,
} from "../catalogue/detail_fences.js";
import type { HeldDetails } from "../catalogue/held_details.js";

import type { ShellRoute } from "./routes.js";

/**
 * How one route's detail is delivered to the workspace and the stage.
 * `loading`: the details load, and the stage's frames load beside them.
 * `checking`: a static catalogue checks its deployment before a screen uses
 * a family file that arrived with another entry; the frames wait for it.
 * `replaced`: another deployment replaced the catalogue before the details
 * arrived; a full page load or the host's new index brings the new data,
 * and the frames wait for it.
 */
export type DetailDelivery =
  | { status: "checking" }
  | { status: "loading" }
  | { status: "ready" }
  | { status: "failed"; retry(): void }
  | { status: "replaced" };

/**
 * Whether the stage's frames start no new load: during a deployment check,
 * and after another deployment replaced the catalogue. A frame that already
 * loads or shows a page keeps it.
 */
export function framesWait(delivery: DetailDelivery | undefined): boolean {
  return delivery?.status === "checking" || delivery?.status === "replaced";
}

/** Request the routed file and the distinct step-screen families of a use case. */
export function routeDetailRequests(
  index: CatalogueReadModel,
  route: ShellRoute,
): readonly DetailRequest[] {
  if (route.view.kind !== "target") return [];
  const routed = route.view.target.entry;
  const snapshotId = route.snapshot;
  if (snapshotId !== undefined)
    return index.comparisonUrl !== null &&
      index.removedEntries.some(
        (record) =>
          record.snapshotId === snapshotId &&
          record.entry.path === routed.path &&
          record.entry.kind === routed.kind,
      )
      ? [{ path: routed.path, snapshotId }]
      : [];
  const entry = currentEntry(index, routed.path);
  if (entry?.kind !== routed.kind) return [];
  const request = entryDetailRequest(entry, true);
  if (entry.kind !== "use-case") return [request];

  const paths = new Set([request.path]);
  const screens = new Map(index.screens.map((screen) => [screen.path, screen]));
  for (const step of entry.steps) {
    const screen = screens.get(step.screenPath);
    if (screen) paths.add(entryDetailRequest(screen, true).path);
  }
  return [...paths].map((path) => ({ path }));
}

/** Compare the ordered file keys of two route requests. */
export function sameDetailKeys(
  left: readonly string[],
  right: readonly string[],
): boolean {
  return (
    left.length === right.length &&
    left.every((key, index) => key === right[index])
  );
}

/**
 * A route's requests with the ones that a part of the page adds. The route's
 * own requests come first, because the first one is the routed file.
 */
export function withExtraRequests(
  route: readonly DetailRequest[],
  extra: readonly DetailRequest[],
): readonly DetailRequest[] {
  const keys = new Set(route.map(detailKey));
  return [
    ...route,
    ...extra.filter((request) => !keys.has(detailKey(request))),
  ];
}

/** The identity of the entry one route renders, independent of object identity. */
export function routeKey(route: ShellRoute): string {
  return route.view.kind === "target"
    ? `${route.view.target.entry.path}\u0000${route.snapshot ?? ""}`
    : route.view.kind;
}

/** Whether every request of a route has an accepted detail. */
function routeReady(
  held: Pick<HeldDetails, "has">,
  requests: readonly DetailRequest[],
): boolean {
  return requests.every((request) => held.has(detailKey(request)));
}

/** What the delivery of one route's details is decided from. */
export interface RouteDeliveryInput {
  /** The details that the installed snapshot holds. */
  details: Pick<HeldDetails, "has">;
  /** The keys of the requested details whose files failed to load. */
  failed: Pick<ReadonlySet<string>, "has">;
  /** Whether the route's last publication refresh failed. */
  refreshFailed: boolean;
  /** Whether another deployment replaced the catalogue. */
  replaced: boolean;
  /** Whether the screen waits for a deployment check on a held family. */
  awaitsDeployment?: boolean;
  requests: readonly DetailRequest[];
  retry(keys: readonly string[]): void;
  retryRefresh(): void;
}

/**
 * The delivery of one route's details. A catalogue that another deployment
 * replaced outranks a failed load or refresh: a route that still waits for a
 * detail shows it replaced, and a route whose details all arrived keeps them.
 * A failed detail or a failed publication refresh fails the route only after
 * every detail has arrived or failed, because a detail that still loads can
 * show another deployment.
 */
export function routeDetailDelivery(
  input: RouteDeliveryInput,
): DetailDelivery | undefined {
  const { requests } = input;
  if (!requests.length) return undefined;
  if (input.awaitsDeployment)
    return { status: input.replaced ? "replaced" : "checking" };
  const ready = routeReady(input.details, requests);
  if (input.replaced)
    return ready ? { status: "ready" } : { status: "replaced" };
  const keys = requests.map(detailKey);
  const settled = keys.every(
    (key) => input.details.has(key) || input.failed.has(key),
  );
  if (!settled) return { status: "loading" };
  if (input.refreshFailed)
    return { status: "failed", retry: input.retryRefresh };
  if (ready) return { status: "ready" };
  return { status: "failed", retry: () => input.retry(keys) };
}
