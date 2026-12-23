/** React ownership of one shell root's data controller. */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from "react";

import type { LiveDescriptorV3 } from "@mokly/model";

import { detailKey, type DetailRequest } from "../catalogue/detail_fences.js";
import type { MoklyVersionError } from "../catalogue/version_error.js";

import type { ComparisonMode } from "./comparison_presentation.js";
import {
  shellStateWithCatalogue,
  type ShellDataSnapshot,
} from "./data_commit.js";
import { ShellDataController } from "./data_controller.js";
import type { LiveEditingStatus } from "./data_descriptor.js";
import {
  routeDetailDelivery,
  routeDetailRequests,
  routeKey,
  sameDetailKeys,
  withExtraRequests,
  type DetailDelivery,
} from "./data_requests.js";
import type { ShellDataSource, ShellLiveSource } from "./data_source.js";
import {
  liveRouteLocation,
  selectedEntry,
  type LiveViewerResume,
} from "./live_selection.js";
import type { ShellState } from "./store_state.js";

/** The installed render capability of Serve and how live editing stands. */
export interface ShellLiveState {
  descriptor: LiveDescriptorV3 | undefined;
  /** Ready, preparing, or failed while the index is live; absent elsewhere. */
  editing: LiveEditingStatus | undefined;
  /** Load the descriptor again after its load failed. */
  retry(): void;
  source: ShellLiveSource | undefined;
}

/** The data one shell root renders from, with the routed entry's delivery. */
export interface ShellDataStore {
  snapshot: ShellDataSnapshot;
  routeDelivery: DetailDelivery | undefined;
  live: ShellLiveState;
  /** Reload one held route detail, including its normal fence and failure state. */
  reloadDetail(request: DetailRequest): void;
  extra: ExtraDetails;
}

/** The details that a part of the page needs beside the route's own. */
export interface ExtraDetails {
  /** The keys of the wanted details whose last load failed. */
  failed: ReadonlySet<string>;
  retry(keys: readonly string[]): void;
  /** Load these details in place of the ones that were wanted before. */
  want(requests: readonly DetailRequest[]): void;
}

interface Current<T> {
  current: T;
}

/** Fetch the routed entry's details under their fences and adopt publications. */
export function useShellDataStore(input: {
  initial: ShellDataSnapshot;
  interactive: boolean;
  comparisonMode: Current<ComparisonMode>;
  onLiveDeploymentChanged?: ((resume: LiveViewerResume) => void) | undefined;
  onVersionError?: ((error: MoklyVersionError) => void) | undefined;
  setState: Dispatch<SetStateAction<ShellState>>;
  source: ShellDataSource | undefined;
  state: ShellState;
  stateRef: Current<ShellState>;
}): ShellDataStore {
  const latest = useRef(input);
  latest.current = input;
  const [controller] = useState(
    () =>
      new ShellDataController(input.initial, input.source, {
        prepare(next) {
          const current = latest.current;
          const state = shellStateWithCatalogue(
            current.stateRef.current,
            next.catalogue,
          );
          return () => {
            current.stateRef.current = state;
            current.setState(state);
          };
        },
        route: () => latest.current.stateRef.current.route,
        ...(input.onLiveDeploymentChanged
          ? {
              liveDeploymentChanged: () => {
                const current = latest.current;
                const state = current.stateRef.current;
                current.onLiveDeploymentChanged?.({
                  selection: state.selection,
                  request:
                    state.liveSelectionRequest ??
                    selectedEntry(state.selection),
                  location: liveRouteLocation(state.route),
                  comparison: state.comparisonIntent
                    ? (state.resumedComparison ?? "side")
                    : current.comparisonMode.current,
                });
              },
            }
          : {}),
        versionError: (error) => latest.current.onVersionError?.(error),
        warn: (message, cause) => console.warn(message, cause),
      }),
  );
  const version = useSyncExternalStore(
    controller.subscribe,
    controller.version,
    controller.version,
  );
  if (controller.failure) throw controller.failure.error;
  const snapshot = controller.snapshot;
  const requests = useMemo(
    () => routeDetailRequests(snapshot.index, input.state.route),
    [snapshot.index, input.state.route],
  );
  const reloadDetail = useCallback(
    (request: DetailRequest) => controller.reload([request]),
    [controller],
  );

  const [extra, setExtra] = useState<readonly DetailRequest[]>([]);
  useEffect(() => {
    if (input.interactive)
      controller.request(withExtraRequests(requests, extra));
  }, [controller, extra, input.interactive, requests]);
  useEffect(() => () => controller.abortLoads(), [controller]);
  useEffect(() => {
    if (input.interactive) return controller.connect();
  }, [controller, input.interactive]);

  const failed = controller.failed;
  const refreshFailed = controller.refreshFailed;
  const replaced = controller.replaced;
  const awaitsDeployment = controller.waitsForScreenDeployment(
    input.state.route,
    requests,
  );
  const delivery = useMemo<DetailDelivery | undefined>(
    () =>
      routeDetailDelivery({
        details: snapshot.details,
        failed,
        refreshFailed: refreshFailed === routeKey(input.state.route),
        replaced,
        awaitsDeployment,
        requests,
        retry: (keys) => controller.retry(keys),
        retryRefresh: controller.retryRefresh,
      }),
    [
      awaitsDeployment,
      controller,
      failed,
      input.state.route,
      refreshFailed,
      replaced,
      requests,
      snapshot.details,
    ],
  );
  const routeDelivery = useStableDelivery(
    delivery,
    requests,
    controller.retryRefresh,
  );
  const descriptor = controller.descriptor;
  const editing = controller.editing;
  const live = useMemo<ShellLiveState>(
    () => ({
      descriptor,
      editing,
      retry: controller.retryDescriptor,
      source: controller.live,
    }),
    [controller, descriptor, editing, version],
  );
  const extraDetails = useMemo<ExtraDetails>(
    () => ({
      failed,
      retry: (keys) => controller.retry(keys),
      want: (next) =>
        setExtra((kept) =>
          sameDetailKeys(kept.map(detailKey), next.map(detailKey))
            ? kept
            : next,
        ),
    }),
    [controller, failed],
  );
  return { snapshot, routeDelivery, live, reloadDetail, extra: extraDetails };
}

function useStableDelivery(
  delivery: DetailDelivery | undefined,
  requests: readonly DetailRequest[],
  retryRefresh: () => void,
): DetailDelivery | undefined {
  const keys = useMemo(
    () => JSON.stringify(requests.map(detailKey)),
    [requests],
  );
  const refresh =
    delivery?.status === "failed" && delivery.retry === retryRefresh;
  const installed = useRef({ delivery, keys, refresh });
  const held = installed.current;
  const value =
    keys === held.keys &&
    refresh === held.refresh &&
    delivery?.status === held.delivery?.status
      ? held.delivery
      : delivery;
  useLayoutEffect(() => {
    installed.current = { delivery: value, keys, refresh };
  }, [value, keys, refresh]);
  return value;
}
