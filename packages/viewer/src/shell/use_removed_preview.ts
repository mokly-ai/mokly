/** React-owned request lifecycle for a removed entry's previous version. */

import { useCallback, useEffect, useReducer, useRef, useState } from "react";

import type { EntryDetailV4 } from "@mokly/model";

import { detailKey } from "../catalogue/detail_fences.js";
import { DeploymentChangedError } from "../catalogue/sources.js";
import { previewKey } from "../previews/descriptor.js";
import {
  createSnapshotPresentationLoader,
  type SnapshotPresentation,
  type SnapshotPresentationLoader,
} from "../previews/presentation.js";
import {
  previewEndpoint,
  renewPreview,
  requestPreview,
  type LoadedPreview,
} from "../previews/request.js";

import {
  removedReadingView,
  removedScreenAddresses,
} from "./canvas_removed_frames.js";
import {
  snapshotPresentationEnvironment,
  useComparisonEnvironment,
} from "./comparison_context.js";
import { useReloadDetail, useRouteDelivery } from "./data_context.js";
import type { RemovedPreviewData } from "./previews.js";
import { useShellStore } from "./store_context.js";

/** Display state for one route-owned previous-version request. */
export type RemovedPreviewState =
  | { status: "unavailable" }
  | { status: "loading" }
  | {
      status: "ready";
      loaded: LoadedPreview;
      presentations: ReadonlyMap<string, SnapshotPresentation>;
    }
  | { status: "failed" };

interface OwnedState {
  key: string;
  selection: string;
  value: RemovedPreviewState;
}

interface LoadedOwner {
  detail: EntryDetailV4 | undefined;
  environment: NonNullable<ReturnType<typeof useComparisonEnvironment>>;
  key: string;
  loader: SnapshotPresentationLoader;
  request: string;
  value: LoadedPreview;
}

/**
 * The historical documents of the frames that the canvas shows: every view
 * of a removed screen's shown viewports, in both schemes, or a page's or a
 * document's one reading frame.
 */
function selectedAddresses(
  loaded: LoadedPreview,
  viewport: "both" | "desktop" | "mobile",
  colorScheme: "dark" | "light",
): readonly string[] {
  return loaded.content.kind === "screen"
    ? removedScreenAddresses(loaded.content.views, viewport)
    : [removedReadingView(loaded.content, colorScheme).url];
}

/**
 * Load only the preview selected by this shell and fence superseded work.
 * Only the part of the selection that chooses the shown frames requests
 * documents again: a screen's viewport choice, because its section shows
 * both schemes, and a document's preview scheme. A page has one document.
 */
export function useRemovedPreview({
  colorScheme: selectedScheme,
  data,
  interactive,
  viewport: selectedViewport,
}: {
  colorScheme: "dark" | "light";
  data: RemovedPreviewData;
  interactive: boolean;
  viewport: "both" | "desktop" | "mobile";
}): { retry(): void; state: RemovedPreviewState } {
  const environment = useComparisonEnvironment();
  const model = useShellStore().catalogue.publicModel;
  const comparisonUrl = model.comparisonUrl;
  const delivery = useRouteDelivery();
  const reloadDetail = useReloadDetail();
  const deliveryStatus = data.kind === "screen" ? delivery?.status : undefined;
  const detail =
    data.kind === "screen"
      ? model.details.get(
          detailKey({
            path: data.path,
            ...(data.snapshotId ? { snapshotId: data.snapshotId } : {}),
          }),
        )
      : undefined;
  const key = previewKey(data);
  const viewport = data.kind === "screen" ? selectedViewport : "both";
  const colorScheme = data.kind === "document" ? selectedScheme : "light";
  const selection = `${viewport}:${colorScheme}`;
  const [attempt, bumpAttempt] = useReducer((value: number) => value + 1, 0);
  const [owned, setOwned] = useState<OwnedState | undefined>(undefined);
  const loaded = useRef<LoadedOwner | undefined>(undefined);
  const retryRequested = useRef(false);
  const retry = useCallback(() => {
    if (data.kind === "screen" && delivery?.status === "failed")
      delivery.retry();
    retryRequested.current = true;
    bumpAttempt();
  }, [data.kind, delivery]);

  useEffect(() => {
    if (!interactive || !environment) return;
    if (deliveryStatus !== undefined && deliveryStatus !== "ready") return;
    const controller = new AbortController();
    const refresh = retryRequested.current;
    const owns = () => !controller.signal.aborted;
    const load = async (): Promise<void> => {
      const delivery = environment.delivery();
      const request = previewEndpoint(
        data,
        { comparisonUrl },
        String(environment.baseUrl),
      );
      const requestKey = request
        ? `${request.endpoint.href}:${request.generation.href}`
        : "";
      let owner =
        !refresh &&
        loaded.current?.key === key &&
        loaded.current.detail === detail &&
        loaded.current.environment === environment &&
        loaded.current.request === requestKey
          ? loaded.current
          : undefined;
      if (owner && delivery.kind === "live") {
        const renewed = await renewPreview(
          owner.value,
          environment,
          controller.signal,
        ).catch(() => false);
        if (!owns()) return;
        if (!renewed && data.kind === "screen") {
          loaded.current = undefined;
          setOwned({ key, selection, value: { status: "loading" } });
          if (!reloadDetail)
            throw new Error("The previous version is unavailable.");
          reloadDetail({
            path: data.path,
            ...(data.snapshotId ? { snapshotId: data.snapshotId } : {}),
          });
          return;
        }
        if (!renewed) owner = undefined;
      }
      if (!owner) {
        loaded.current = undefined;
        setOwned({ key, selection, value: { status: "loading" } });
        if (!request) throw new Error("The previous version is unavailable.");
        const value = await requestPreview(
          data,
          request,
          environment,
          controller.signal,
          detail,
        );
        if (!owns()) return;
        owner = {
          detail,
          environment,
          key,
          loader: createSnapshotPresentationLoader(
            value.generation,
            "removed-preview",
            delivery,
            snapshotPresentationEnvironment(environment),
          ),
          request: requestKey,
          value,
        };
        loaded.current = owner;
      }
      const presentations = await Promise.all(
        selectedAddresses(owner.value, viewport, colorScheme).map((address) =>
          owner.loader.load(address, controller.signal),
        ),
      );
      if (!owns()) return;
      loaded.current = owner;
      retryRequested.current = false;
      setOwned({
        key,
        selection,
        value: {
          status: "ready",
          loaded: owner.value,
          presentations: new Map(
            presentations.map((presentation) => [
              presentation.snapshotAddress,
              presentation,
            ]),
          ),
        },
      });
    };
    void load().catch((error: unknown) => {
      if (!owns()) return;
      if (error instanceof DeploymentChangedError) {
        setOwned({ key, selection, value: { status: "loading" } });
        return;
      }
      loaded.current = undefined;
      retryRequested.current = false;
      setOwned({ key, selection, value: { status: "failed" } });
    });
    return () => controller.abort();
  }, [
    attempt,
    colorScheme,
    comparisonUrl,
    deliveryStatus,
    detail,
    environment,
    interactive,
    key,
    reloadDetail,
    selection,
    viewport,
  ]);

  return {
    retry,
    state:
      data.kind === "screen" && delivery?.status === "failed"
        ? { status: "failed" }
        : data.kind === "screen" &&
            delivery &&
            (delivery.status !== "ready" || !detail)
          ? { status: delivery.status === "ready" ? "failed" : "loading" }
          : owned?.key === key
            ? owned.selection === selection
              ? owned.value
              : { status: "loading" }
            : interactive && environment
              ? { status: "loading" }
              : { status: "unavailable" },
  };
}
