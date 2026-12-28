/** Load route files and publication refreshes under the delivery fences. */

import type {
  CatalogueReadModel,
  DeploymentFileV1,
  EntryDetailV6,
} from "@mokly/model";

import {
  detailKey,
  fenceDetail,
  type DetailRequest,
} from "../catalogue/detail_fences.js";
import { DetailPositionError } from "../catalogue/detail_positions.js";
import {
  holdDetail,
  type HeldDetailFile,
  type HeldDetails,
} from "../catalogue/held_details.js";
import { MoklyVersionError } from "../catalogue/version_error.js";

import { routeDetailRequests, sameDetailKeys } from "./data_requests.js";
import { reuseDetailFile } from "./data_reuse.js";
import type { ShellDataSource } from "./data_source.js";
import type { ShellRoute } from "./routes.js";

/** The outcome of loading one detail against the installed index. */
export type DetailOutcome =
  | { kind: "accepted"; detail: HeldDetailFile; index: CatalogueReadModel }
  | { kind: "deployment" }
  | { kind: "version"; error: MoklyVersionError }
  | { kind: "failed"; detailTransport?: true };

/** Start one optional static deployment check for a page change. */
export function startDeploymentCheck(
  source: ShellDataSource,
  requests: readonly DetailRequest[],
):
  | {
      controller: AbortController;
      promise: Promise<DeploymentFileV1 | undefined>;
    }
  | undefined {
  if (!source.loadDeployment || !requests.length) return undefined;
  const controller = new AbortController();
  return {
    controller,
    promise: source.loadDeployment(controller.signal).catch(() => undefined),
  };
}

/**
 * Load one detail and apply its fence. On a revision mismatch the index is
 * requested once more; an index of another deployment, or a pair that still
 * disagrees, does not install.
 */
export async function loadFencedDetail(
  source: ShellDataSource,
  index: CatalogueReadModel,
  request: DetailRequest,
  signal: AbortSignal,
  deployment?: Promise<DeploymentFileV1 | undefined>,
): Promise<DetailOutcome> {
  const deploymentResult = deployment?.catch(() => undefined);
  const outcome = await loadDetailPair(source, index, request, signal);
  if (outcome.kind === "accepted" || outcome.kind === "deployment")
    return outcome;
  const deploymentFile = await deploymentResult;
  return deploymentFile !== undefined &&
    deploymentFile.deploymentId !== index.deploymentId
    ? { kind: "deployment" }
    : outcome;
}

/** Read and fence a pair independently of the optional deployment check. */
async function loadDetailPair(
  source: ShellDataSource,
  index: CatalogueReadModel,
  request: DetailRequest,
  signal: AbortSignal,
): Promise<DetailOutcome> {
  const loaded = await loadTransport(() =>
    source.loadDetail(request, index, signal),
  );
  if (loaded.kind === "failed")
    return { kind: "failed", detailTransport: true };
  if (loaded.kind !== "loaded") return loaded;
  const detail = loaded.value;
  let fence = fenceDetail(index, request, detail);
  let installed = index;
  if (fence.kind === "revision") {
    const retry = await loadTransport(() => source.loadIndex(signal));
    if (retry.kind !== "loaded") return retry;
    installed = retry.value;
    if (installed.deploymentId !== index.deploymentId)
      return { kind: "deployment" };
    fence = fenceDetail(installed, request, detail);
    if (fence.kind === "revision") return { kind: "failed" };
  }
  if (fence.kind === "deployment") return { kind: "deployment" };
  if (fence.kind === "rejected") return { kind: "failed" };
  const held = decode(request, fence.detail);
  return held
    ? { kind: "accepted", detail: held, index: installed }
    : { kind: "failed" };
}

/** The outcome of one publication refresh. */
type RefreshOutcome =
  | {
      kind: "accepted";
      index: CatalogueReadModel;
      details: readonly HeldDetailFile[];
    }
  | { kind: "deployment" }
  | { kind: "version"; error: MoklyVersionError }
  | { kind: "failed" };

/**
 * Fetch the index and the current route's details, and require one revision
 * on both at or above the message's. The index is requested once more when
 * the pair disagrees. A route that needs different files starts again.
 */
export async function loadRefresh(
  source: ShellDataSource,
  installed: CatalogueReadModel,
  route: () => ShellRoute,
  revision: number,
  signal: AbortSignal,
  heldDetails?: () => HeldDetails,
): Promise<RefreshOutcome> {
  let restarts = 0;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const loaded = await loadTransport(() => source.loadIndex(signal));
    if (loaded.kind !== "loaded") return loaded;
    const index = loaded.value;
    if (index.deploymentId !== installed.deploymentId)
      return { kind: "deployment" };
    const requestedRoute = route();
    const requests = routeDetailRequests(index, requestedRoute);
    const loadedDetails = await loadTransport(() =>
      Promise.all(
        requests.map((request) => source.loadDetail(request, index, signal)),
      ),
    );
    if (loadedDetails.kind !== "loaded") return loadedDetails;
    const details = loadedDetails.value;
    const destination = route();
    if (
      restarts < 4 &&
      destination !== requestedRoute &&
      !sameDetailKeys(
        requests.map(detailKey),
        routeDetailRequests(index, destination).map(detailKey),
      )
    ) {
      restarts += 1;
      attempt -= 1;
      continue;
    }
    const fences = requests.map((request, at) =>
      fenceDetail(index, request, details[at]!),
    );
    if (fences.some((fence) => fence.kind === "deployment"))
      return { kind: "deployment" };
    if (
      index.revision >= revision &&
      fences.every((fence) => fence.kind === "accepted")
    ) {
      const held = heldDetails?.();
      const accepted: HeldDetailFile[] = [];
      for (const [at, request] of requests.entries()) {
        const detail = details[at]!;
        const previous = held?.get(detailKey(request));
        const file =
          previous && previous.detailId === detail.detailId
            ? "revision" in detail
              ? reuseDetailFile(previous, {
                  ...previous,
                  revision: detail.revision,
                })
              : previous
            : decode(request, detail);
        if (!file) return { kind: "failed" };
        accepted.push(file);
      }
      return { kind: "accepted", index, details: accepted };
    }
  }
  return { kind: "failed" };
}

/** Classify only source failures; processing a loaded document can still throw. */
async function loadTransport<T>(
  load: () => Promise<T>,
): Promise<
  | { kind: "loaded"; value: T }
  | { kind: "failed" }
  | { kind: "version"; error: MoklyVersionError }
> {
  try {
    return { kind: "loaded", value: await load() };
  } catch (error) {
    if (error instanceof MoklyVersionError) return { kind: "version", error };
    return { kind: "failed" };
  }
}

function decode(
  request: DetailRequest,
  file: EntryDetailV6,
): HeldDetailFile | undefined {
  try {
    return holdDetail(request, file);
  } catch (error) {
    if (error instanceof DetailPositionError) return undefined;
    throw error;
  }
}
