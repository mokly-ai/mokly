import {
  mimeEssence,
  readBoundedBody,
  readCatalogueResponse,
  sameResponseUrl,
  type CatalogueReadEnvironment,
} from "./catalogue_response.js";
import {
  MAX_ELEMENT_MAP_BYTES,
  readElementMap,
  type ElementMapReadResult,
} from "./element_map_reader.js";

export type ElementMapFetchResult =
  | ElementMapReadResult
  | { kind: "missing"; status: 404 | 410 }
  | { kind: "retry" };

/** Read one map and report whether a failed read can be retried. */
export async function fetchElementMap(
  url: URL,
  signal: AbortSignal,
  credentials: "same-origin" | "omit",
  environment: CatalogueReadEnvironment,
): Promise<ElementMapFetchResult> {
  signal.throwIfAborted();
  if (url.href.includes("#")) return { kind: "retry" };
  const requested = new URL(url);
  try {
    return await readCatalogueResponse(
      environment,
      "element-map",
      url,
      {
        credentials,
        signal,
      },
      async (response) => {
        signal.throwIfAborted();
        if (!sameResponseUrl(response.url, requested)) return { kind: "retry" };
        const { status } = response;
        if (status === 404 || status === 410)
          return { kind: "missing", status };
        if (
          !response.ok ||
          mimeEssence(response.headers.get("content-type")) !==
            "application/json"
        )
          return { kind: "retry" };

        const body = await readBoundedBody(
          response,
          signal,
          MAX_ELEMENT_MAP_BYTES,
        );
        signal.throwIfAborted();
        if (!body) return { kind: "invalid", rule: "size" };
        return readElementMap(body);
      },
    );
  } catch {
    signal.throwIfAborted();
    return { kind: "retry" };
  }
}
