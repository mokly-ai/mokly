/** Host marker placement over registry-owned frame sessions. */

import { intersectRectangles } from "@mokly/frame/internal";

import type {
  InstanceRef,
  MarkerState,
  ViewerEvents,
  ViewerMarker,
} from "../host/types.js";

import { visibleFrameBox } from "./component_geometry.js";
import { matchesFrameElement } from "./frame_element_targets.js";
import {
  frameHasInstance,
  matchesFrameInstance,
  validFrameUsage,
} from "./frame_instances.js";
import {
  elementMarkerMeasurement,
  markerElementDemand,
  markerTarget,
  sameMarkerTargets,
  type MarkerMeasurement,
  type MarkerTarget,
} from "./frame_marker_elements.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { markerRect, markerStatus } from "./marker_geometry.js";
import type { MarkerPlacement, MarkerStore } from "./marker_store.js";

/** Match host markers to authenticated shell-frame geometry. */
export class ShellFrameMarkers {
  private targets: readonly MarkerTarget[] = [];
  private lastStates: readonly MarkerState[] | undefined;
  private invalid = false;
  private initialized = false;
  private disposed = false;
  private reportedErrors = new Set<string>();

  constructor(
    private root: HTMLElement,
    private registry: ShellFrameRegistry,
    private sessions: () => readonly ShellFrameSession[],
    private store: MarkerStore,
    private events: () => ViewerEvents,
    private report: (error: unknown) => Error,
    private presentation: { current(): boolean; layer(): HTMLElement | null },
  ) {}

  update(markers: readonly ViewerMarker[]): void {
    if (this.disposed) return;
    const targets = markers.map(markerTarget);
    const invalid =
      new Set(targets.map(({ id }) => id)).size !== targets.length;
    if (
      this.initialized &&
      this.invalid === invalid &&
      sameMarkerTargets(this.targets, targets)
    )
      return;
    this.initialized = true;
    this.targets = targets;
    this.lastStates = undefined;
    if (invalid) {
      this.invalid = true;
      this.store.set([]);
      this.report(new Error("Marker ids must be unique."));
      return;
    }
    this.invalid = false;
    if (!targets.length) {
      this.publish([]);
      return;
    }
    for (const session of this.demandElements().keys())
      void this.registry.elements.prepare(session);
    this.registry.refreshGeometry();
    this.evaluate();
  }

  changed(): void {
    this.evaluate();
  }

  demandInstances = (): readonly ShellFrameSession[] => {
    if (this.invalid || !this.targets.length) return [];
    return this.sessions().filter((session) =>
      this.targets.some(
        (target) =>
          "instance" in target &&
          matchesFrameInstance(session, target.instance) &&
          frameHasInstance(session, target.instance.key),
      ),
    );
  };

  demandElements = () =>
    markerElementDemand(
      this.registry,
      this.invalid || !this.presentation.current() ? [] : this.targets,
      this.sessions(),
    );

  private evaluate(): void {
    if (!this.initialized || this.disposed || this.invalid) return;
    const current = this.presentation.current();
    const layer = this.presentation.layer();
    const placements: MarkerPlacement[] = [];
    const sessions = current ? this.sessions() : [];
    for (const target of this.targets) {
      const session = sessions.find((candidate) =>
        "element" in target
          ? matchesFrameElement(candidate, target.element)
          : matchesFrameInstance(candidate, target.instance),
      );
      const usageReady = Boolean(session && validFrameUsage(session));
      const measurement =
        session && usageReady
          ? "element" in target
            ? elementMarkerMeasurement(this.registry, session, target.element)
            : this.measureInstance(session, target.instance)
          : undefined;
      const rect =
        session && layer && measurement?.boxes
          ? this.place(session, measurement.boxes, layer)
          : undefined;
      const status = markerStatus({
        current,
        matched: Boolean(session?.mounted && session.element.isConnected),
        usageReady,
        present: measurement?.present ?? false,
        measurement: measurement?.pending
          ? "pending"
          : measurement?.boxes
            ? "ready"
            : "failed",
        visible: Boolean(rect),
      });
      if (status === "pending") return;
      if (measurement?.failure)
        this.reportMeasurement(
          `${"element" in target ? "element" : "instance"}:${measurement.failure.cycle}`,
          measurement.failure.error,
        );
      placements.push({
        id: target.id,
        status,
        ...(measurement?.match && status !== "unavailable"
          ? { match: measurement.match }
          : {}),
        ...(rect && status === "visible" ? { rect } : {}),
      });
    }
    this.publish(placements);
  }

  private measureInstance(
    session: ShellFrameSession,
    instance: InstanceRef,
  ): MarkerMeasurement {
    const present = frameHasInstance(session, instance.key);
    const snapshot = this.registry.geometry.snapshot(session);
    const result = snapshot.result;
    const boundary =
      result?.kind === "ready"
        ? result.boundaries.find(({ key }) => key === instance.key)
        : undefined;
    const error =
      result?.kind === "error"
        ? result.error
        : result?.kind === "ready" && present && !boundary
          ? new Error("Marker boundary unavailable.")
          : undefined;
    return {
      present,
      pending: snapshot.pending,
      ...(boundary
        ? { boxes: boundary.ranges.flatMap(({ boxes }) => boxes) }
        : {}),
      ...(error === undefined
        ? {}
        : { failure: { cycle: snapshot.cycle, error } }),
    };
  }

  private place(
    session: ShellFrameSession,
    boxes: Parameters<typeof markerRect>[0],
    layer: HTMLElement,
  ) {
    const frame = session.element;
    const visible = visibleFrameBox(frame);
    if (!visible || !frame.offsetWidth || !frame.offsetHeight) return;
    const stage = session.layout?.stage?.current;
    const layerBounds = layer.getBoundingClientRect();
    const stageBounds = (stage ?? this.root).getBoundingClientRect();
    const clip = intersectRectangles(visible, stageBounds);
    const bounded = clip && intersectRectangles(clip, layerBounds);
    if (!bounded) return;
    const frameBounds = frame.getBoundingClientRect();
    return markerRect(boxes, {
      frameLeft: frameBounds.left,
      frameTop: frameBounds.top,
      frameClientLeft: frame.clientLeft,
      frameClientTop: frame.clientTop,
      scaleX: frameBounds.width / frame.offsetWidth,
      scaleY: frameBounds.height / frame.offsetHeight,
      clip: bounded,
      originLeft: layerBounds.left,
      originTop: layerBounds.top,
    });
  }

  private publish(placements: readonly MarkerPlacement[]): void {
    this.store.set(placements);
    const states = placements.map(({ id, status, match }) => ({
      id,
      status,
      ...(match ? { match } : {}),
    }));
    if (sameStates(this.lastStates, states)) return;
    this.lastStates = states;
    this.events().onMarkerChange?.(states);
  }

  private reportMeasurement(cycle: string, error: unknown): void {
    if (
      this.reportedErrors.has(cycle) ||
      this.registry.elements.reportedPickError(error)
    )
      return;
    this.reportedErrors.add(cycle);
    if (this.reportedErrors.size > 32)
      this.reportedErrors.delete(this.reportedErrors.values().next().value!);
    this.report(error);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.targets = [];
  }
}

function sameStates(
  previous: readonly MarkerState[] | undefined,
  next: readonly MarkerState[],
): boolean {
  return Boolean(
    previous &&
    previous.length === next.length &&
    previous.every(
      (state, index) =>
        state.id === next[index]?.id &&
        state.status === next[index]?.status &&
        state.match === next[index]?.match,
    ),
  );
}
