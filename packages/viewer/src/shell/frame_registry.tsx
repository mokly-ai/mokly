/** React-scoped ownership for mounted consumer frames. */

import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";

import {
  sameOriginAdapter,
  type FrameAdapter,
  type FrameEvent,
  type MountedFrame,
} from "@mokly/frame";
import {
  registerFrameSession,
  releaseFrameSession,
} from "@mokly/frame/internal";
import type { CatalogueUsage } from "@mokly/model";

import type { CatalogueReadEnvironment } from "../catalogue/catalogue_response.js";

import type {
  FrameElementMapIdentity,
  FrameElementReads,
} from "./frame_element_cache.js";
import { ShellFrameElementController } from "./frame_element_controller.js";
import { ShellFrameElementGeometry } from "./frame_element_geometry.js";
import { ShellFrameGeometryController } from "./frame_geometry_controller.js";
import { ShellFrameInspectState } from "./frame_inspect_state.js";
import { ShellInspectionController } from "./frame_inspection_controller.js";
import type { FrameLayout } from "./frame_layout_context.js";
import { HostInstanceScrolls } from "./host_instance_scrolls.js";

/** Complete identity of one frame rendered by the current shell route. */
export interface ShellFrameIdentity {
  colorScheme?: "dark" | "light";
  entryPath: string;
  stepIndex?: number;
  variantPath?: string;
  viewport?: "desktop" | "mobile";
}

/** Whether two identities name the same frame. */
export function sameFrameIdentity(
  current: ShellFrameIdentity,
  next: ShellFrameIdentity,
): boolean {
  return (
    current.colorScheme === next.colorScheme &&
    current.entryPath === next.entryPath &&
    current.stepIndex === next.stepIndex &&
    current.variantPath === next.variantPath &&
    current.viewport === next.viewport
  );
}

/** A mounted session exposed to inspection and marker hooks. */
export interface ShellFrameSession {
  readonly controller: AbortController;
  readonly element: HTMLIFrameElement;
  readonly generation: number;
  readonly elementMapIdentity?: FrameElementMapIdentity;
  appliedUsageRevision?: number;
  identity: ShellFrameIdentity;
  layout?: FrameLayout;
  sources?: readonly string[];
  mounted?: MountedFrame;
  ready: Promise<MountedFrame>;
  source: string;
  status: "error" | "loading" | "ready";
  usage: CatalogueUsage;
  usageRevision: number;
}

type RegistryListener = () => void;
type FrameEventListener = (
  session: ShellFrameSession,
  event: FrameEvent,
) => void;

/** Per-shell registry; sessions never leak across independent viewer roots. */
export class ShellFrameRegistry {
  private readonly sessions = new Set<ShellFrameSession>();
  private readonly listeners = new Set<RegistryListener>();
  private readonly eventListeners = new Set<FrameEventListener>();
  private generation = 0;
  private revision = 0;
  readonly geometry: ShellFrameGeometryController;
  readonly elementGeometry: ShellFrameElementGeometry;
  readonly inspection: ShellInspectionController;
  readonly elements: ShellFrameElementController;
  /** Each mount's Inspect state, which follows the shown tab, and the hold. */
  readonly inspectState: ShellFrameInspectState;
  readonly hostScrolls = new HostInstanceScrolls();

  constructor(
    readonly adapter: FrameAdapter,
    readonly baseUrl?: string | URL,
    elementReads?: FrameElementReads,
    readonly previewAdapter?: FrameAdapter,
  ) {
    this.geometry = new ShellFrameGeometryController(this);
    this.elementGeometry = new ShellFrameElementGeometry(this);
    this.inspection = new ShellInspectionController(this);
    this.inspectState = new ShellFrameInspectState(
      () => this.values(),
      () => this.elements.inspectShown(),
    );
    this.elements = new ShellFrameElementController(elementReads, () =>
      this.inspectState.changed(),
    );
  }

  /** Snapshot the sessions currently owned by this shell. */
  values(): readonly ShellFrameSession[] {
    return [...this.sessions];
  }

  /** Observe mount, update, readiness, and disposal changes. */
  subscribe(listener: RegistryListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Observe authenticated events together with the session that emitted them. */
  subscribeEvents(listener: FrameEventListener): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  /** Stable scalar snapshot for React external-store subscriptions. */
  snapshot = (): number => this.revision;

  emit(session: ShellFrameSession, event: FrameEvent): void {
    if (!this.sessions.has(session)) return;
    if (event.type === "geometry") {
      this.elements.geometry(session);
      this.refreshGeometry([session]);
    }
    for (const listener of this.eventListeners) listener(session, event);
  }

  refreshGeometry(sessions?: readonly ShellFrameSession[]): void {
    void this.geometry.refresh(sessions).catch(() => undefined);
    void this.elementGeometry.refresh(sessions).catch(() => undefined);
  }

  add(session: ShellFrameSession): void {
    this.sessions.add(session);
    registerFrameSession(session.element, session);
    this.elements.add(session);
    this.changed();
  }

  nextGeneration(): number {
    this.generation += 1;
    return this.generation;
  }

  remove(session: ShellFrameSession): void {
    releaseFrameSession(session.element, session);
    if (this.sessions.delete(session)) {
      this.elements.remove(session);
      this.changed();
    }
  }

  changed(): void {
    this.revision += 1;
    this.elements.sync();
    this.geometry.sync();
    this.elementGeometry.sync();
    this.inspectState.changed();
    for (const listener of this.listeners) listener();
  }
}

const FrameRegistryContext = createContext<ShellFrameRegistry | undefined>(
  undefined,
);

/** Supply isolated adapter ownership to one shell component tree. */
export function ShellFrameRegistryProvider({
  adapter,
  baseUrl,
  previewAdapter,
  children,
  credentials = "same-origin",
  hostListens = false,
  readEnvironment,
}: {
  adapter?: FrameAdapter;
  baseUrl?: string | URL;
  previewAdapter?: FrameAdapter;
  children: ReactNode;
  credentials?: FrameElementReads["credentials"];
  hostListens?: boolean;
  readEnvironment?: CatalogueReadEnvironment;
}) {
  const [localAdapter] = useState(sameOriginAdapter);
  const selected = adapter ?? localAdapter;
  const registry = useMemo(
    () =>
      new ShellFrameRegistry(
        selected,
        baseUrl,
        readEnvironment && { environment: readEnvironment, credentials },
        previewAdapter,
      ),
    [baseUrl, credentials, previewAdapter, readEnvironment, selected],
  );
  useLayoutEffect(() => () => registry.elements.reset(), [registry]);
  useLayoutEffect(() => {
    registry.elements.setDemand({ hostListens });
  }, [registry, hostListens]);
  return (
    <FrameRegistryContext.Provider value={registry}>
      {children}
    </FrameRegistryContext.Provider>
  );
}

/** Read the current frame registry when the stage is live. */
export function useOptionalShellFrameRegistry():
  ShellFrameRegistry | undefined {
  return useContext(FrameRegistryContext);
}

/** Read the one inspection controller shared by this shell root. */
export function useOptionalShellInspectionController():
  ShellInspectionController | undefined {
  return useOptionalShellFrameRegistry()?.inspection;
}
