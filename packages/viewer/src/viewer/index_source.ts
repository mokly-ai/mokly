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
import type {
  MoklyLiveViewerProps,
  MoklyViewerProps,
  ViewerLiveTransport,
} from "../host/types.js";
import type { ShellDataSource } from "../shell/data_source.js";
import type { LiveViewerResume } from "../shell/live_selection.js";

import {
  liveDetailLoader,
  loadLiveDeployment,
  loadLiveIndex,
} from "./embedded_live_reads.js";
import { embeddedLiveSource } from "./embedded_live_source.js";
import { embeddedReads } from "./environment.js";

export interface SourceIdentity {
  index: IndexSource;
  origin: string | undefined;
  liveOrigin: string | undefined;
  detail: DetailSource | undefined;
  adapter: FrameAdapter;
  indexKey: object;
  sourceKey: object;
  tag: object | undefined;
}

/** Keep both keys of the installed source while a candidate opens. */
export function useSourceIdentity(
  props: MoklyViewerProps | MoklyLiveViewerProps,
  adapter: FrameAdapter,
  installed: SourceIdentity | undefined,
): SourceIdentity {
  const { index: source, baseUrl, detail, sourceTag } = props;
  const index = source instanceof URL ? source.href : source;
  let origin: string | undefined;
  try {
    origin = baseUrl === undefined ? undefined : sourceUrl(baseUrl).origin;
  } catch {
    origin = String(baseUrl);
  }
  const liveOrigin = "live" in props ? props.live.origin : undefined;
  const indexKey = useMemo(
    () =>
      installed &&
      index === installed.index &&
      origin === installed.origin &&
      liveOrigin === installed.liveOrigin
        ? installed.indexKey
        : {},
    [index, origin, liveOrigin, installed],
  );
  const sourceKey = useMemo(
    () =>
      installed &&
      indexKey === installed.indexKey &&
      detail === installed.detail &&
      adapter === installed.adapter
        ? installed.sourceKey
        : {},
    [indexKey, detail, adapter, installed],
  );
  const tag = useMemo(
    () => (installed?.sourceKey === sourceKey ? installed.tag : sourceTag),
    [sourceKey],
  );
  return {
    index,
    origin,
    liveOrigin,
    detail,
    adapter,
    indexKey,
    sourceKey,
    tag,
  };
}

/** One load of an index source, with retry; an object validates at once. */
export function useIndexSource(
  identity: object,
  source: IndexSource,
  baseUrl: string | URL | undefined,
  liveOrigin: string | undefined,
  getTransport: () => ViewerLiveTransport | undefined,
  installed:
    | { key: object; loaded: LoadedIndex; resume: LiveViewerResume | undefined }
    | undefined,
) {
  const [attempt, setAttempt] = useState<{
    identity: object;
    resume?: LiveViewerResume;
    preparingAgain?: true;
  }>();
  const activeAttempt = attempt?.identity === identity ? attempt : undefined;
  if (attempt && !activeAttempt) setAttempt(undefined);
  const key = activeAttempt ?? installed?.key ?? identity;
  const reuse = installed?.key === key ? installed : undefined;
  const resume = activeAttempt ? activeAttempt.resume : reuse?.resume;
  const immediate = useMemo(() => {
    if (reuse) return { loaded: reuse.loaded };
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
  const prepareAgain = useCallback(
    () =>
      setAttempt({
        identity,
        ...(resume ? { resume } : {}),
        preparingAgain: true,
      }),
    [identity, resume],
  );
  return {
    key,
    ...(current?.loaded ? { loaded: current.loaded } : {}),
    ...(current?.error ? { error: current.error } : {}),
    resume,
    retry: () => setAttempt({ identity, ...(resume ? { resume } : {}) }),
    reload,
    prepareAgain:
      activeAttempt?.preparingAgain && !reuse ? undefined : prepareAgain,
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
