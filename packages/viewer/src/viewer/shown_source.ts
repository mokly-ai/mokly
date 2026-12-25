/**
 * The source on the stage of one mounted viewer. A new source replaces it in
 * place once its index and the details of the shown route are ready, so the
 * shell keeps its state and the old source stays on the stage until then.
 */

import { useEffect, useMemo, useState } from "react";
import type { RefObject } from "react";

import type { FrameAdapter } from "@mokly/frame";

import type { DetailRequest } from "../catalogue/detail_fences.js";
import type { HeldDetailFile } from "../catalogue/held_details.js";
import type {
  DetailSource,
  IndexSource,
  LoadedIndex,
} from "../catalogue/sources.js";
import { DeliveryFetchError } from "../catalogue/sources.js";
import type { ViewerLiveSource } from "../host/live_source.js";
import type { MoklyLiveViewerProps, MoklyViewerProps } from "../host/types.js";
import { loadFencedDetail } from "../shell/data_loading.js";
import { routeDetailRequests } from "../shell/data_requests.js";
import type { ShellDataSource } from "../shell/data_source.js";
import type { LiveViewerResume } from "../shell/live_selection.js";
import type { ShellRoute } from "../shell/routes.js";

import { embeddedDataSource } from "./index_source.js";

type ViewerProps = MoklyViewerProps | MoklyLiveViewerProps;

/** What one source's reads report to the mounted viewer. */
export interface SourceEvents {
  deploymentChanged(): void;
  detailFailed(): void;
}

/** One loaded source with the props that its reads use. */
export interface ViewerSource {
  /** The load identity of the index, which a retry or a reload renews. */
  key: object;
  sourceKey: object;
  tag: object | undefined;
  loaded: LoadedIndex;
  index: IndexSource;
  detail: DetailSource | undefined;
  live: ViewerLiveSource | undefined;
  adapter: FrameAdapter;
  /** The last props that named this source; its reads use their transport. */
  props: { current: ViewerProps };
  data: ShellDataSource;
  resume: LiveViewerResume | undefined;
}

/** The source on the stage, with the route details read before it showed. */
export interface ShownSource {
  source: ViewerSource;
  details: readonly HeldDetailFile[];
}

/** Make the source that the current props name, once its index loaded. */
export function useRequestedSource(input: {
  key: object;
  sourceKey: object;
  index: IndexSource;
  loaded: LoadedIndex | undefined;
  props: ViewerProps;
  live: ViewerLiveSource | undefined;
  adapter: FrameAdapter;
  resume: LiveViewerResume | undefined;
  events: RefObject<SourceEvents>;
}): ViewerSource | undefined {
  const { key, sourceKey, index, loaded, live, adapter, resume, events } =
    input;
  const { detail } = input.props;
  const requested = useMemo(() => {
    if (!loaded) return undefined;
    const props = { current: input.props };
    const data = embeddedDataSource(
      index,
      loaded,
      detail,
      {
        deploymentChanged: () => events.current.deploymentChanged(),
        detailFailed: () => events.current.detailFailed(),
      },
      {
        getTransport: () => {
          const current = props.current;
          return "live" in current ? current.transport : undefined;
        },
        ...(live ? { live } : {}),
      },
    );
    return {
      key,
      sourceKey,
      tag: input.props.sourceTag,
      loaded,
      index,
      detail,
      live,
      adapter,
      props,
      data,
      resume,
    };
  }, [key, loaded, sourceKey, resume, events]);
  if (requested) requested.props.current = input.props;
  return requested;
}

/**
 * Keep the shown source until the requested one has its index and the
 * details of the shown route. A viewer with no mounted shell shows the
 * requested source at once. A newer request drops the reads of an older one.
 */
export function useShownSource(
  requested: ViewerSource | undefined,
  route: ShellRoute | undefined,
) {
  const [held, setHeld] = useState<ShownSource>();
  const [prepared, setPrepared] = useState<{
    source: ViewerSource;
    route: ShellRoute;
    result: { details: readonly HeldDetailFile[] } | { cause: unknown };
  }>();
  const pending = held !== undefined && held.source !== requested;
  const result =
    prepared?.source === requested && prepared?.route === route
      ? prepared?.result
      : undefined;
  const next =
    requested &&
    (!held || (!route && pending) || (pending && result && "details" in result))
      ? {
          source: requested,
          details: result && "details" in result ? result.details : [],
        }
      : undefined;
  if (next) setHeld(next);
  useEffect(() => {
    if (!requested || !pending || !route || result) return;
    const controller = new AbortController();
    const requests = routeDetailRequests(requested.loaded.index, route);
    void readRoute(requested, requests, controller.signal).then(
      (details) => {
        if (!controller.signal.aborted)
          setPrepared({ source: requested, route, result: { details } });
      },
      (cause: unknown) => {
        if (!controller.signal.aborted)
          setPrepared({ source: requested, route, result: { cause } });
      },
    );
    return () => controller.abort();
  }, [pending, requested, result, route]);
  return {
    shown: next ?? held,
    error: pending && result && "cause" in result ? result : undefined,
  };
}

async function readRoute(
  source: ViewerSource,
  requests: readonly DetailRequest[],
  signal: AbortSignal,
): Promise<readonly HeldDetailFile[]> {
  return Promise.all(
    requests.map(async (request) => {
      const outcome = await loadFencedDetail(
        source.data,
        source.loaded.index,
        request,
        signal,
      );
      if (outcome.kind === "version") throw outcome.error;
      if (
        outcome.kind !== "accepted" ||
        outcome.index.revision !== source.loaded.index.revision
      )
        throw new DeliveryFetchError();
      return outcome.detail;
    }),
  );
}
