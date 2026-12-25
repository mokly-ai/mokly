/**
 * The source on the stage of one mounted viewer. A new source installs in
 * place so the shell keeps its state.
 */

import { useEffect, useMemo, useState } from "react";
import type { RefObject } from "react";

import type { FrameAdapter } from "@mokly/frame";

import type { DetailRequest } from "../catalogue/detail_fences.js";
import type { HeldDetailFile } from "../catalogue/held_details.js";
import type { LoadedIndex } from "../catalogue/sources.js";
import { DeliveryFetchError } from "../catalogue/sources.js";
import type { ViewerLiveSource } from "../host/live_source.js";
import type { MoklyLiveViewerProps, MoklyViewerProps } from "../host/types.js";
import { loadFencedDetail } from "../shell/data_loading.js";
import { routeDetailRequests } from "../shell/data_requests.js";
import type { ShellDataSource } from "../shell/data_source.js";
import type { LiveViewerResume } from "../shell/live_selection.js";
import type { ShellRoute } from "../shell/routes.js";

import { embeddedDataSource, type SourceIdentity } from "./index_source.js";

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
  identity: SourceIdentity;
  loaded: LoadedIndex;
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

type RoutePreparation =
  { details: readonly HeldDetailFile[] } | { cause: unknown; reload?: true };

class RouteTransportError extends DeliveryFetchError {}

/** Make the source that the current props name, once its index loaded. */
export function useRequestedSource(input: {
  key: object;
  identity: SourceIdentity;
  installed: ViewerSource | undefined;
  loaded: LoadedIndex | undefined;
  props: ViewerProps;
  live: ViewerLiveSource | undefined;
  resume: LiveViewerResume | undefined;
  events: RefObject<SourceEvents>;
}): ViewerSource | undefined {
  const { key, identity, installed, loaded, live, resume, events } = input;
  const { adapter, detail, index, sourceKey } = identity;
  const requested = useMemo(() => {
    if (installed?.key === key && installed.identity.sourceKey === sourceKey)
      return installed;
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
      identity,
      loaded,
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
 * Prepare the requested source for the shown route. A newer request drops
 * the reads of an older one.
 */
export function useShownSource(
  requested: ViewerSource | undefined,
  route: ShellRoute | undefined,
  requireRouteDetails: boolean,
  prepareAgain: (() => void) | undefined,
) {
  const [held, setHeld] = useState<ShownSource>();
  const [prepared, setPrepared] = useState<{
    source: ViewerSource;
    route: ShellRoute;
    result: RoutePreparation;
  }>();
  const pending = held !== undefined && held.source !== requested;
  const result =
    prepared?.source === requested && (prepared?.route === route || !route)
      ? prepared?.result
      : undefined;
  const failure = result && "cause" in result ? result : undefined;
  const details =
    result && "details" in result
      ? result.details
      : failure?.cause instanceof RouteTransportError && !requireRouteDetails
        ? []
        : undefined;
  const reload = failure?.reload ? prepareAgain : undefined;
  const next =
    requested && (!held || (pending && (details || (!route && !failure))))
      ? { source: requested, details: details ?? [] }
      : undefined;
  if (next) setHeld(next);
  useEffect(() => {
    if (!requested || !pending || !route) return;
    if (reload) return reload();
    if (result) return;
    const controller = new AbortController();
    const requests = routeDetailRequests(requested.loaded.index, route);
    void readRoute(requested, requests, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted)
          setPrepared({ source: requested, route, result });
      },
      (cause: unknown) => {
        if (!controller.signal.aborted)
          setPrepared({ source: requested, route, result: { cause } });
      },
    );
    return () => controller.abort();
  }, [pending, requested, reload, result, route]);
  return {
    shown: next ?? held,
    error: pending && !reload && !next ? failure : undefined,
  };
}

async function readRoute(
  source: ViewerSource,
  requests: readonly DetailRequest[],
  signal: AbortSignal,
): Promise<RoutePreparation> {
  const index = source.loaded.index;
  const details = await Promise.all(
    requests.map(async (request) => {
      const outcome = await loadFencedDetail(
        source.data,
        index,
        request,
        signal,
      );
      if (outcome.kind === "version") throw outcome.error;
      if (outcome.kind === "failed")
        throw outcome.detailTransport
          ? new RouteTransportError()
          : new DeliveryFetchError();
      if (
        outcome.kind === "deployment" ||
        outcome.index.revision > index.revision
      )
        return undefined;
      if (outcome.index.revision !== index.revision)
        throw new DeliveryFetchError();
      return outcome.detail;
    }),
  );
  return details.every((detail) => detail !== undefined)
    ? { details }
    : { cause: new DeliveryFetchError(), reload: true };
}
