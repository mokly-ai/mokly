/** The same-origin routes of the standalone shell that Serve and `build` deliver. */

import type { CatalogueReadModel } from "@mokly/model";

import {
  familyDetailPath,
  INDEX_PATH,
  removedEntryDetailPath,
} from "../catalogue/delivery_paths.js";
import { adoptFetchedCatalogueIndex } from "../catalogue/index_reader.js";
import {
  DeliveryFetchError,
  loadDeploymentFile,
  fetchJson,
  loadDetailResult,
  type JsonFetch,
} from "../catalogue/sources.js";
import type { ShellDataSource } from "../shell/data_source.js";

import { standaloneLiveSource } from "./live_source.js";

/** The browser surface the standalone transports use. */
export interface StandaloneWindow {
  location: { href: string; reload(): void };
  fetch: JsonFetch;
  EventSource?: typeof EventSource | undefined;
}

/**
 * The fetch of every standalone read. The shell reads only the stub's own
 * origin, and that origin can need its cookie, for example behind a private
 * preview proxy, so each read sends same-origin credentials.
 */
export function ownOriginFetch(win: StandaloneWindow): JsonFetch {
  return (input, init) =>
    win.fetch(input, { ...init, credentials: "same-origin" });
}

/** Fetch the index the stub's origin serves. */
export async function fetchStandaloneIndex(
  win: StandaloneWindow,
  signal: AbortSignal,
): Promise<CatalogueReadModel> {
  const root = new URL("/", win.location.href);
  const { value } = await fetchJson(
    new URL(INDEX_PATH, root),
    signal,
    ownOriginFetch(win),
  );
  return adoptFetchedCatalogueIndex(value);
}

/** Read the index, details and live routes of the stub's own origin. */
export function standaloneDataSource(
  win: StandaloneWindow,
  staticCatalogue = true,
): ShellDataSource {
  const root = new URL("/", win.location.href);
  const fetch = ownOriginFetch(win);
  return {
    loadIndex: (signal) => fetchStandaloneIndex(win, signal),
    loadDetail(request, index, signal) {
      if (request.snapshotId !== undefined && index.comparisonUrl === null)
        return Promise.reject(new DeliveryFetchError());
      const path =
        request.snapshotId === undefined
          ? familyDetailPath(request.path)
          : removedEntryDetailPath(index.comparisonUrl!, request.path);
      return loadDetailResult(new URL(path, root), root, signal, fetch);
    },
    deploymentChanged() {
      win.location.reload();
    },
    ...(staticCatalogue
      ? {
          loadDeployment: (signal: AbortSignal) =>
            loadDeploymentFile(root, signal, fetch),
        }
      : {}),
    live: standaloneLiveSource(win),
  };
}
