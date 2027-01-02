/** React ownership of one shell root's data controller. */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type { LiveDescriptorV3 } from "@mokly/model";

import { detailKey, type DetailRequest } from "../catalogue/detail_fences.js";

import { sourceSnapshot, type ShellDataSnapshot } from "./data_commit.js";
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
  controllerHost,
  type InstalledSource,
  type ShellDataStoreInput,
} from "./data_store_host.js";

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
  /** Whether another deployment replaced the catalogue. */
  replaced: boolean;
}

/** The details that a part of the page needs beside the route's own. */
export interface ExtraDetails {
  /** The keys of the wanted details whose files failed to load. */
  failed: Pick<ReadonlySet<string>, "has">;
  retry(keys: readonly string[]): void;
  /** Load these details in place of the ones that were wanted before. */
  want(requests: readonly DetailRequest[]): void;
}

/**
 * Fetch the routed entry's details under their fences and adopt publications.
 * A new source gets its own controller over `index` and `details`, and only
 * the controller of the installed source changes the shell: a late answer of
 * an older source is dropped.
 */
export function useShellDataStore(input: ShellDataStoreInput): ShellDataStore {
  const latest = useRef(input);
  latest.current = input;
  const installedRef = useRef<InstalledSource>(undefined);
  const create = (
    snapshot: ShellDataSnapshot,
    source: ShellDataSource | undefined,
  ): InstalledSource => {
    const controller: ShellDataController = new ShellDataController(
      snapshot,
      source,
      controllerHost(
        latest,
        () => installedRef.current?.controller === controller,
      ),
    );
    return { source, controller };
  };
  const [held, setHeld] = useState(() => create(input.initial, input.source));
  let installed = held;
  if (held.source !== input.source) {
    const snapshot = sourceSnapshot(
      held.controller.snapshot,
      input.index,
      input.details,
    );
    installed = create(snapshot, input.source);
    setHeld(installed);
    input.setState((state) => input.sourceState(state, snapshot.catalogue));
  }
  installedRef.current = installed;
  const { controller } = installed;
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
  // The controller of a replaced source stops its loads and its stream.
  const mounted = useRef<ShellDataController>(undefined);
  useEffect(() => {
    mounted.current = controller;
    return () => {
      mounted.current = undefined;
      // StrictMode mounts again before this turn, and its loads go on.
      queueMicrotask(() => {
        if (mounted.current !== controller) controller.abortLoads();
      });
    };
  }, [controller]);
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
  return {
    snapshot,
    routeDelivery,
    live,
    reloadDetail,
    extra: extraDetails,
    replaced,
  };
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
