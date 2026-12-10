import {
  readCatalogueResponse,
  sameResponseUrl,
  type CatalogueReadEnvironment,
} from "../catalogue/catalogue_response.js";
import {
  DEPLOYMENT_PATH,
  entryDetailPath,
  removedEntryDetailPath,
} from "../catalogue/delivery_paths.js";
import { readDeploymentFile } from "../catalogue/deployment_reader.js";
import { adoptFetchedEntryDetail } from "../catalogue/detail_reader.js";
import { adoptFetchedCatalogueIndex } from "../catalogue/index_reader.js";
import {
  DeliveryFetchError,
  readJsonResponse,
  sourceUrl,
} from "../catalogue/sources.js";
import type { ShellDataSource } from "../shell/data_source.js";

export function readLiveJson(
  environment: CatalogueReadEnvironment,
  kind: "index" | "detail" | "deployment" | "live",
  url: URL,
  signal: AbortSignal,
) {
  return readCatalogueResponse(
    environment,
    kind,
    url,
    { signal },
    (response, transported) => {
      if (transported && !sameResponseUrl(response.url, url))
        throw new DeliveryFetchError();
      return readJsonResponse(url, signal, response);
    },
  );
}

export async function loadLiveIndex(
  environment: CatalogueReadEnvironment,
  source: string | URL,
  signal: AbortSignal,
) {
  const { value, url } = await readLiveJson(
    environment,
    "index",
    sourceUrl(source),
    signal,
  );
  return { index: adoptFetchedCatalogueIndex(value), root: new URL("/", url) };
}

export function liveDetailLoader(
  environment: CatalogueReadEnvironment,
): ShellDataSource["loadDetail"] {
  return async ({ path, snapshotId }, index, signal) => {
    if (snapshotId !== undefined && index.comparisonUrl === null)
      throw new DeliveryFetchError();
    const relative =
      snapshotId === undefined
        ? entryDetailPath(path)
        : removedEntryDetailPath(index.comparisonUrl!, path);
    const { value } = await readLiveJson(
      environment,
      "detail",
      new URL(relative, environment.baseUrl),
      signal,
    );
    return adoptFetchedEntryDetail(value);
  };
}

export async function loadLiveDeployment(
  environment: CatalogueReadEnvironment,
  signal: AbortSignal,
) {
  try {
    const { value } = await readLiveJson(
      environment,
      "deployment",
      new URL(DEPLOYMENT_PATH, environment.baseUrl),
      signal,
    );
    return readDeploymentFile(value);
  } catch (error) {
    if (signal.aborted) throw error;
    return undefined;
  }
}
