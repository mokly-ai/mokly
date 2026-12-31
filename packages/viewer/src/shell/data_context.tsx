/** React access to the routed detail delivery and the live render capability. */

import { createContext, useContext, useMemo, type ReactNode } from "react";

import type { DetailRequest } from "../catalogue/detail_fences.js";
import type {
  ComponentRenderRequest,
  ComponentRenderSuccess,
} from "../components/render_types.js";

import type { ShellDataSnapshot } from "./data_commit.js";
import type { DetailDelivery } from "./data_requests.js";
import type { ExtraDetails, ShellDataStore } from "./data_store.js";

/** The temporary previews of the live render capability. */
export interface TemporaryPreviews {
  /** The descriptor generation that owns this capability. */
  generation: string;
  /** The index revision a render request must carry. */
  revision: number;
  /** The deployment the capability belongs to. */
  deploymentId: string;
  /** Whether Serve also renders edits of the components inside a view. */
  instances: boolean;
  render(
    request: Omit<ComponentRenderRequest, "revision">,
    signal: AbortSignal,
  ): Promise<ComponentRenderSuccess>;
  expired(previewUrl: string, signal: AbortSignal): Promise<boolean>;
}

/** Behaviour the standalone shell builds in the browser from Serve JSON. */
export interface ViewerCapabilities {
  temporaryPreviews: TemporaryPreviews;
}

/** Live prop editing in Serve before its capability installs. */
export type LiveEditingStart =
  { status: "preparing" } | { status: "failed"; retry(): void };

interface RenderContextValue {
  capabilities?: ViewerCapabilities;
  editingStart?: LiveEditingStart;
  liveDeployment: string | undefined;
  livePort?: number | "pending";
}

interface RouteDeliveryContextValue {
  routeDelivery?: DetailDelivery;
  reloadDetail?: (request: DetailRequest) => void;
}

const ExtraDetailsContext = createContext<ExtraDetails | undefined>(undefined);
const RenderContext = createContext<RenderContextValue>({
  liveDeployment: undefined,
});
const RouteDeliveryContext = createContext<RouteDeliveryContextValue>({});
const InstalledCatalogue = createContext<ShellDataSnapshot | undefined>(
  undefined,
);

/** Provide one shell root's detail delivery and live capability. */
export function ShellDataBoundary({
  children,
  store,
}: {
  children: ReactNode;
  store: ShellDataStore;
}) {
  const { descriptor, editing, retry, source, waits } = store.live;
  const index = store.snapshot.index;
  const capabilities = useMemo<ViewerCapabilities | undefined>(() => {
    if (!descriptor || !source) return undefined;
    const revision = index.revision;
    return {
      temporaryPreviews: {
        generation: descriptor.generation,
        revision,
        deploymentId: index.deploymentId,
        instances: descriptor.render.instances === true,
        render: (request, signal) =>
          source.render(descriptor, { ...request, revision }, signal),
        expired: (previewUrl, signal) =>
          source.previewExpired(previewUrl, signal),
      },
    };
  }, [descriptor, index.deploymentId, index.revision, source]);
  const editingStart = useMemo<LiveEditingStart | undefined>(
    () =>
      capabilities || !editing || editing === "ready"
        ? undefined
        : editing === "failed"
          ? { status: "failed", retry }
          : { status: "preparing" },
    [capabilities, editing, retry],
  );
  // The live port of Serve, or `pending` until the first descriptor
  // installs or its load fails.
  const livePort: number | "pending" | undefined =
    descriptor?.livePort ?? (waits ? "pending" : undefined);
  const renderValue = useMemo(
    () => ({
      liveDeployment: source ? index.deploymentId : undefined,
      ...(capabilities ? { capabilities } : {}),
      ...(editingStart ? { editingStart } : {}),
      ...(livePort === undefined ? {} : { livePort }),
    }),
    [capabilities, editingStart, index.deploymentId, livePort, source],
  );
  const routeValue = useMemo(
    () => ({
      ...(store.routeDelivery ? { routeDelivery: store.routeDelivery } : {}),
      reloadDetail: store.reloadDetail,
    }),
    [store.routeDelivery, store.reloadDetail],
  );
  return (
    <RenderContext value={renderValue}>
      <RouteDeliveryContext value={routeValue}>
        <ExtraDetailsContext value={store.extra}>
          <InstalledCatalogue value={store.snapshot}>
            {children}
          </InstalledCatalogue>
        </ExtraDetailsContext>
      </RouteDeliveryContext>
    </RenderContext>
  );
}

export function useInstalledCatalogue(): ShellDataSnapshot | undefined {
  return useContext(InstalledCatalogue);
}

/** The installed Serve deployment, even while its descriptor loads. */
export function useLiveDeployment(): string | undefined {
  return useContext(RenderContext).liveDeployment;
}

/**
 * The live port that Serve's descriptor names, `pending` until a viewer that
 * follows Serve installs its first descriptor or fails to load it, and
 * absent elsewhere.
 */
export function useLivePort(): number | "pending" | undefined {
  return useContext(RenderContext).livePort;
}

/** The render capability of a viewer that follows Serve. */
export function useViewerCapabilities(): ViewerCapabilities | undefined {
  return useContext(RenderContext).capabilities;
}

/**
 * Live prop editing that waits for, or failed to load, its descriptor in
 * Serve; `undefined` once the capability installs and outside Serve.
 */
export function useLiveEditingStart(): LiveEditingStart | undefined {
  return useContext(RenderContext).editingStart;
}

/** The delivery of the route's details; absent on home and missing routes. */
export function useRouteDelivery(): DetailDelivery | undefined {
  return useContext(RouteDeliveryContext).routeDelivery;
}

/** The loads of the details that a part of the page needs beside the route's. */
export function useExtraDetails(): ExtraDetails | undefined {
  return useContext(ExtraDetailsContext);
}

/** Reload a held route detail through the shell's data owner. */
export function useReloadDetail(): RouteDeliveryContextValue["reloadDetail"] {
  return useContext(RouteDeliveryContext).reloadDetail;
}
