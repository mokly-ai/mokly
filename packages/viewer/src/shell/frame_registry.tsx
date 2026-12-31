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

import { ShellFrameElementController } from "./frame_element_controller.js";
import { ShellFrameElementGeometry } from "./frame_element_geometry.js";
import { listFailed } from "./frame_element_session.js";
import { ShellFrameGeometryController } from "./frame_geometry_controller.js";
import { ShellFrameInspectState } from "./frame_inspect_state.js";
import { ShellInspectionController } from "./frame_inspection_controller.js";
import type { ShellInspectionKind } from "./frame_inspection_types.js";
import type { FrameLayout } from "./frame_layout_context.js";
import { HostInstanceScrolls } from "./host_instance_scrolls.js";
import { ShellLiveScreens } from "./live_screens.js";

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
  appliedUsageRevision?: number;
  identity: ShellFrameIdentity;
  layout?: FrameLayout;
  sources?: readonly string[];
  mounted?: MountedFrame;
  pointer?: FramePointerEvent;
  ready: Promise<MountedFrame>;
  /** Set while a usage update replaces the mount, for an adapter without `updateUsage`. */
  replacing?: boolean;
  source: string;
  status: "error" | "loading" | "ready";
  usage: CatalogueUsage;
  usageRevision: number;
}

export type FramePointerEvent = Extract<FrameEvent, { type: "canvas-pointer" }>;

/** What the registry knew of the shell when a frame event arrived. */
export interface FrameEventArrival {
  /** The frame's previous pointer sample, for a `canvas-pointer` event. */
  previousPointer: FramePointerEvent | undefined;
  /**
   * The kind of the inspection's claim. A listener can end the claim, so a
   * later listener reads here who owned the event.
   */
  claim: ShellInspectionKind | undefined;
}

type RegistryListener = () => void;
type FrameEventListener = (
  session: ShellFrameSession,
  event: FrameEvent,
  arrival: FrameEventArrival,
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
  /** Where live frames mount, and which of them did not start. */
  readonly liveScreens: ShellLiveScreens;

  constructor(
    readonly adapter: FrameAdapter,
    readonly baseUrl?: string | URL,
    readonly previewAdapter?: FrameAdapter,
  ) {
    this.liveScreens = new ShellLiveScreens(adapter, baseUrl);
    this.geometry = new ShellFrameGeometryController(this);
    this.elementGeometry = new ShellFrameElementGeometry(this);
    this.inspection = new ShellInspectionController(this);
    this.inspectState = new ShellFrameInspectState(
      () => this.values(),
      () => this.elements.inspectShown(),
    );
    // A new list can hold an element that a marker or a highlight names. A
    // failed one ends the boxes that they show, also while a read runs.
    this.elements = new ShellFrameElementController(
      () => this.inspectState.changed(),
      (session) => {
        const failed = listFailed(this.elements.getState(session));
        if (failed) this.elementGeometry.supersede([session]);
        // A refresh of no frame gives its notice at once, so that a retry
        // cannot hide the failed list.
        void this.elementGeometry
          .refresh(failed ? [] : [session])
          .catch(() => undefined);
      },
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

  /**
   * Observe authenticated events with what the shell knew at their arrival.
   * A listener that subscribes during an event hears the next event.
   */
  subscribeEvents(listener: FrameEventListener): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  /** Stable scalar snapshot for React external-store subscriptions. */
  snapshot = (): number => this.revision;

  emit(session: ShellFrameSession, event: FrameEvent): void {
    if (!this.sessions.has(session)) return;
    const arrival: FrameEventArrival = {
      previousPointer:
        event.type === "canvas-pointer" ? session.pointer : undefined,
      claim: this.inspection.getSnapshot().active?.kind,
    };
    if (event.type === "canvas-pointer") session.pointer = event;
    else if (event.type === "geometry") this.refreshGeometry([session]);
    else if (event.type === "layers") this.elements.layersChanged(session);
    else if (
      (event.type === "hover" || event.type === "click") &&
      event.element !== undefined
    )
      this.elements.named(session, event.element);
    // Each listener of the event's arrival hears it once, unless an earlier
    // listener removes it, and a listener that throws stops no other one.
    // The first failure leaves `emit` after the last listener.
    let failure: { error: unknown } | undefined;
    for (const listener of [...this.eventListeners]) {
      if (!this.eventListeners.has(listener)) continue;
      try {
        listener(session, event, arrival);
      } catch (error) {
        failure ??= { error };
      }
    }
    if (failure) throw failure.error;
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
  hostListens = false,
}: {
  adapter?: FrameAdapter;
  baseUrl?: string | URL;
  previewAdapter?: FrameAdapter;
  children: ReactNode;
  hostListens?: boolean;
}) {
  const [localAdapter] = useState(sameOriginAdapter);
  const selected = adapter ?? localAdapter;
  const registry = useMemo(
    () => new ShellFrameRegistry(selected, baseUrl, previewAdapter),
    [baseUrl, previewAdapter, selected],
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
