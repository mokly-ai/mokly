/**
 * The source on the stage of one mounted viewer. A new source replaces it in
 * place once its index and the details of the shown route are ready, so the
 * shell keeps its state and the old source stays on the stage until then.
 */

import { useEffect, useMemo, useState } from "react";
import type { RefObject } from "react";

import type { FrameAdapter } from "@mokly/frame";
import type { CatalogueReadModel } from "@mokly/model";

import type { DetailRequest } from "../catalogue/detail_fences.js";
import type { HeldDetailFile } from "../catalogue/held_details.js";
import type {
  DetailSource,
  IndexSource,
  LoadedIndex,
} from "../catalogue/sources.js";
import type { ViewerLiveSource } from "../host/live_source.js";
import type { MoklyLiveViewerProps, MoklyViewerProps } from "../host/types.js";
import { loadFencedDetail } from "../shell/data_loading.js";
import type { ShellDataSource } from "../shell/data_source.js";
import type { LiveViewerResume } from "../shell/live_selection.js";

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
  key: unknown;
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

/** The detail requests of the shown route in another index. */
export type RouteRequests = (
  index: CatalogueReadModel,
) => readonly DetailRequest[];

/** Make the source that the current props name, once its index loaded. */
export function useRequestedSource(input: {
  key: unknown;
  loaded: LoadedIndex | undefined;
  props: ViewerProps;
  live: ViewerLiveSource | undefined;
  adapter: FrameAdapter;
  resume: LiveViewerResume | undefined;
  events: RefObject<SourceEvents>;
}): ViewerSource | undefined {
  const { key, loaded, live, adapter, resume, events } = input;
  const { detail } = input.props;
  const index = input.props.index;
  const indexValue = index instanceof URL ? index.href : index;
  const requested = useMemo(() => {
    if (!loaded) return undefined;
    const props = { current: input.props };
    const data = embeddedDataSource(
      indexValue,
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
      loaded,
      index: indexValue,
      detail,
      live,
      adapter,
      props,
      data,
      resume,
    };
  }, [key, loaded, detail, live, adapter, resume, events]);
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
  routeRequests: RefObject<RouteRequests | undefined>,
): ShownSource | undefined {
  const [held, setHeld] = useState<ShownSource>();
  const immediate = useMemo(
    () => requested && { source: requested, details: [] },
    [requested],
  );
  const mounted = routeRequests.current !== undefined;
  const pending = mounted && held !== undefined && held.source !== requested;
  const shown =
    held && held.source === requested ? held : pending ? held : immediate;
  useEffect(() => {
    if (!requested) return;
    if (!pending) {
      if (immediate && shown === immediate && held !== immediate)
        setHeld(immediate);
      return;
    }
    const controller = new AbortController();
    const requests = routeRequests.current?.(requested.loaded.index) ?? [];
    void readRoute(requested, requests, controller.signal).then((details) => {
      if (!controller.signal.aborted) setHeld({ source: requested, details });
    });
    return () => controller.abort();
  }, [held, immediate, pending, requested, routeRequests, shown]);
  return shown;
}

/**
 * Read the route's details from the new source under their fences. A detail
 * that fails is left out, so the shell reads it again, with its own failure
 * state, after the source shows.
 */
async function readRoute(
  source: ViewerSource,
  requests: readonly DetailRequest[],
  signal: AbortSignal,
): Promise<readonly HeldDetailFile[]> {
  const outcomes = await Promise.all(
    requests.map((request) =>
      loadFencedDetail(source.data, source.loaded.index, request, signal).catch(
        () => ({ kind: "failed" }) as const,
      ),
    ),
  );
  return outcomes.flatMap((outcome) =>
    outcome.kind === "accepted" &&
    outcome.index.revision === source.loaded.index.revision
      ? [outcome.detail]
      : [],
  );
}
