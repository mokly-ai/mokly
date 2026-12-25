/** Load and validate the index source of one mounted viewer. */

import { useCallback, useEffect, useMemo, useState } from "react";

import type { FrameAdapter } from "@mokly/frame";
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
import type { ViewerLiveTransport } from "../host/types.js";
import type { ShellDataSource } from "../shell/data_source.js";
import type { LiveViewerResume } from "../shell/live_selection.js";

import {
  liveDetailLoader,
  loadLiveDeployment,
  loadLiveIndex,
} from "./embedded_live_reads.js";
import { embeddedLiveSource } from "./embedded_live_source.js";
import { embeddedReads } from "./environment.js";

export function useSourceIdentity(
  source: IndexSource,
  baseUrl: string | URL | undefined,
  live: ViewerLiveSource | undefined,
  detail: DetailSource | undefined,
  adapter: FrameAdapter,
) {
  const index = source instanceof URL ? source.href : source;
  let origin: string | undefined;
  try {
    origin = baseUrl === undefined ? undefined : sourceUrl(baseUrl).origin;
  } catch {
    origin = String(baseUrl);
  }
  const liveOrigin = live?.origin;
  const indexKey = useMemo(() => ({}), [index, origin, liveOrigin]);
  const sourceKey = useMemo(() => ({}), [indexKey, detail, adapter]);
  return { index, indexKey, liveOrigin, sourceKey };
}

/** One load of an index source, with retry; an object validates at once. */
export function useIndexSource(
  identity: object,
  source: IndexSource,
  baseUrl: string | URL | undefined,
  liveOrigin: string | undefined,
  getTransport: () => ViewerLiveTransport | undefined,
) {
  const [attempt, setAttempt] = useState<{
    identity: object;
    resume?: LiveViewerResume;
  }>();
  const activeAttempt = attempt?.identity === identity ? attempt : undefined;
  const key = activeAttempt ?? identity;
  const resume = activeAttempt?.resume;
  const immediate = useMemo(() => {
    try {
      if (
        liveOrigin !== undefined &&
        (isObjectSource(source) ||
          baseUrl !== undefined ||
          sourceUrl(source).origin !== liveOrigin)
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
      const { signal } = controller;
      const load =
        liveOrigin !== undefined && !isObjectSource(source)
          ? loadLiveIndex(
              embeddedReads(liveOrigin, getTransport),
              source,
              signal,
            )
          : loadIndexSource(source, baseUrl, signal);
      void load.then(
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
  const reload = useCallback(
    (resume: LiveViewerResume) => setAttempt({ identity, resume }),
    [identity],
  );
  return {
    key,
    ...(current?.loaded ? { loaded: current.loaded } : {}),
    ...(current?.error ? { error: current.error } : {}),
    resume,
    retry: () => setAttempt({ identity, ...(resume ? { resume } : {}) }),
    reload,
  };
}

/** The transports of an embedded viewer: its index and detail sources. */
export function embeddedDataSource(
  source: IndexSource,
  loaded: LoadedIndex,
  detail: DetailSource | undefined,
  events: { deploymentChanged(): void; detailFailed(): void },
  {
    live,
    getTransport,
  }: {
    live?: ViewerLiveSource;
    getTransport?: () => ViewerLiveTransport | undefined;
  } = {},
): ShellDataSource {
  const reads = live && embeddedReads(loaded.root, getTransport);
  return {
    async loadIndex(signal): Promise<CatalogueReadModel> {
      if (isObjectSource(source)) return loaded.index;
      const refreshed = reads
        ? await loadLiveIndex(reads, source, signal)
        : await loadIndexSource(source, undefined, signal);
      return refreshed.index;
    },
    loadDetail: reads
      ? liveDetailLoader(reads)
      : async (request, _index, signal) => {
          if (!detail) throw new DeliveryFetchError();
          const result = await detail(request.path, request.snapshotId);
          signal.throwIfAborted();
          return loadDetailResult(result, loaded.root, signal);
        },
    deploymentChanged: () => events.deploymentChanged(),
    detailFailed: () => events.detailFailed(),
    ...(reads && loaded.index.live ? { live: embeddedLiveSource(reads) } : {}),
    ...(!isObjectSource(source) && loaded.index.live === undefined
      ? {
          loadDeployment: (signal: AbortSignal) =>
            reads
              ? loadLiveDeployment(reads, signal)
              : loadDeploymentFile(loaded.root, signal),
        }
      : {}),
  };
}
