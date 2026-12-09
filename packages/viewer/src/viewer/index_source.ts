/** Load and validate the index source of one mounted viewer. */

import { useEffect, useMemo, useState } from "react";

import type { CatalogueReadModel } from "@mokly/model";

import {
  isObjectSource,
  DeliveryFetchError,
  readObjectSource,
  loadDeploymentFile,
  loadDetailResult,
  loadIndexSource,
  sourceUrl,
  type DetailSource,
  type IndexSource,
  type LoadedIndex,
} from "../catalogue/sources.js";
import type { ViewerLiveSource } from "../host/live_source.js";
import type { ViewerCredentials, ViewerSelection } from "../host/types.js";
import type { ShellDataSource } from "../shell/data_source.js";
import { serveLiveTransport } from "../standalone/live_source.js";

import { embeddedFetch } from "./environment.js";

/** The identity whose change remounts the shell: object, URL value, or origin. */
function sourceIdentity(
  source: IndexSource,
  baseUrl: string | URL | undefined,
): readonly unknown[] {
  let origin: string | undefined;
  try {
    origin = baseUrl === undefined ? undefined : sourceUrl(baseUrl).origin;
  } catch {
    origin = String(baseUrl);
  }
  return [source instanceof URL ? source.href : source, origin];
}

/** One load of an index source, with retry; an object validates at once. */
export function useIndexSource(
  source: IndexSource,
  baseUrl: string | URL | undefined,
  credentials: ViewerCredentials = "omit",
  live?: ViewerLiveSource,
) {
  const [first, second] = sourceIdentity(source, baseUrl);
  const liveOrigin = live?.origin;
  const identity = useMemo(
    () => ({}),
    [credentials, first, second, liveOrigin],
  );
  const [attempt, setAttempt] = useState<{
    identity: object;
    selection?: ViewerSelection;
  }>();
  const activeAttempt = attempt?.identity === identity ? attempt : undefined;
  const key = activeAttempt ?? identity;
  const selection = activeAttempt?.selection;
  const immediate = useMemo(() => {
    try {
      if (
        liveOrigin !== undefined &&
        (isObjectSource(source) || sourceUrl(source).origin !== liveOrigin)
      )
        throw new DeliveryFetchError(
          "The live source must use the catalogue origin.",
        );
      if (!isObjectSource(source)) return undefined;
      return { loaded: readObjectSource(source, baseUrl) };
    } catch (cause) {
      return { error: { cause } };
    }
  }, [key]);
  const [result, setResult] = useState<{
    key: typeof key;
    loaded?: LoadedIndex;
    error?: { cause: unknown };
  }>();
  useEffect(() => {
    if (immediate) return;
    const controller = new AbortController();
    // StrictMode discards its first effect before this turn. Do not start its transport.
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      void loadIndexSource(
        source,
        baseUrl,
        controller.signal,
        embeddedFetch(credentials),
      ).then(
        (loaded) => {
          if (!controller.signal.aborted) setResult({ key, loaded });
        },
        (cause: unknown) => {
          if (!controller.signal.aborted) setResult({ key, error: { cause } });
        },
      );
    });
    return () => controller.abort();
  }, [immediate, key]);
  const current = immediate ?? (result?.key === key ? result : undefined);
  return {
    key,
    ...(current?.loaded ? { loaded: current.loaded } : {}),
    ...(current?.error ? { error: current.error } : {}),
    selection,
    retry: () => setAttempt({ identity, ...(selection ? { selection } : {}) }),
    reload: (selection: ViewerSelection) => setAttempt({ identity, selection }),
  };
}

/** The transports of an embedded viewer: its index and detail sources. */
export function embeddedDataSource(
  source: IndexSource,
  loaded: LoadedIndex,
  detail: DetailSource,
  events: { deploymentChanged(): void; detailFailed(): void },
  {
    credentials = "omit",
    live,
  }: {
    credentials?: ViewerCredentials | undefined;
    live?: ViewerLiveSource;
  } = {},
): ShellDataSource {
  const fetch = embeddedFetch(credentials);
  return {
    async loadIndex(signal): Promise<CatalogueReadModel> {
      if (isObjectSource(source)) return loaded.index;
      return (await loadIndexSource(source, undefined, signal, fetch)).index;
    },
    async loadDetail(request, _index, signal) {
      const result = await detail(request.path, request.snapshotId);
      signal.throwIfAborted();
      return loadDetailResult(result, loaded.root, signal, fetch);
    },
    deploymentChanged: () => events.deploymentChanged(),
    detailFailed: () => events.detailFailed(),
    ...(live && loaded.index.live
      ? {
          live: serveLiveTransport(new URL("/", live.origin), credentials, {
            fetch: (input, init) => globalThis.fetch(input, init),
            EventSource: globalThis.EventSource,
          }),
        }
      : {}),
    ...(!isObjectSource(source) && loaded.index.live === undefined
      ? {
          loadDeployment: (signal: AbortSignal) =>
            loadDeploymentFile(loaded.root, signal, fetch),
        }
      : {}),
  };
}
