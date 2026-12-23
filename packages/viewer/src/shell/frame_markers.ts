/** Host marker placement over registry-owned frame sessions. */

import { intersectRectangles } from "@mokly/frame/internal";

import type { InstanceRef, MarkerState, ViewerEvents } from "../host/types.js";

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
  sameMarkerTargets,
  type MarkerMeasurement,
} from "./frame_marker_elements.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import type { MarkerTarget, MarkerTargets } from "./host_targets.js";
import { markerCause, type MissingViewCause } from "./marker_cause.js";
import { markerRect, markerStatus } from "./marker_geometry.js";
import type { MarkerPlacement, MarkerStore } from "./marker_store.js";

/** Match host markers to authenticated shell-frame geometry. */
export class ShellFrameMarkers {
  private targets: readonly MarkerTarget[] = [];
  private lastStates: readonly MarkerState[] | undefined;
  /** The last placements of the current targets, in their order. */
  private placed: readonly MarkerPlacement[] | undefined;
  /** The current evaluation. A new list and disposal end it too. */
  private pass = 0;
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
    private layer: () => HTMLElement | null,
    private missingView: MissingViewCause,
  ) {}

  update({ list: targets, uniqueIds }: MarkerTargets): void {
    if (this.disposed) return;
    const invalid = !uniqueIds;
    if (
      this.initialized &&
      this.invalid === invalid &&
      sameMarkerTargets(this.targets, targets)
    )
      return;
    this.initialized = true;
    this.targets = targets;
    this.lastStates = undefined;
    this.placed = undefined;
    this.pass += 1;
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
      this.invalid ? [] : this.targets,
      this.sessions(),
    );

  /**
   * Place each marker. A marker whose measurement is pending keeps its last
   * placement and holds no other marker, but the first placements of a list of
   * targets wait until every marker has one. An error callback can start a new
   * evaluation or dispose of the viewer, and this one then publishes nothing.
   */
  private evaluate(): void {
    if (!this.initialized || this.disposed || this.invalid) return;
    const pass = ++this.pass;
    const layer = this.layer();
    const placements: MarkerPlacement[] = [];
    const sessions = this.sessions();
    for (const [index, target] of this.targets.entries()) {
      const session = sessions.find((candidate) =>
        showsScope(candidate, target),
      );
      const usageReady = Boolean(session && validFrameUsage(session));
      const measurement =
        session && usageReady ? this.measure(session, target) : undefined;
      const rect =
        session && layer && measurement?.boxes
          ? this.place(session, measurement.boxes, layer)
          : undefined;
      const status = markerStatus({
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
      if (status === "pending") {
        const kept = this.placed?.[index];
        if (!kept) return;
        placements.push(kept);
        continue;
      }
      if (measurement?.failure) {
        this.reportMeasurement(
          `${"element" in target ? "element" : "instance"}:${measurement.failure.cycle}`,
          measurement.failure.error,
        );
        if (pass !== this.pass) return;
      }
      placements.push({
        id: target.id,
        status,
        ...(status === "unavailable"
          ? {
              cause: markerCause(
                target,
                this.registry.values(),
                measurement?.cause,
                this.missingView,
              ),
            }
          : {}),
        ...(measurement?.match && status !== "unavailable"
          ? { match: measurement.match }
          : {}),
        ...(rect && status === "visible" ? { rect } : {}),
      });
    }
    this.publish(placements);
  }

  private measure(
    session: ShellFrameSession,
    target: MarkerTarget,
  ): MarkerMeasurement | undefined {
    if ("element" in target)
      return elementMarkerMeasurement(this.registry, session, target.element);
    return "instance" in target
      ? this.measureInstance(session, target.instance)
      : undefined;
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
      ...(present ? {} : { cause: "absent" }),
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
    this.placed = placements;
    this.store.set(placements);
    const states = placements.map(({ id, status, cause, match }) => ({
      id,
      status,
      ...(cause ? { cause } : {}),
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
    this.pass += 1;
    this.targets = [];
  }
}

/** Whether a frame shows the scope of a marker's target. */
function showsScope(session: ShellFrameSession, target: MarkerTarget): boolean {
  if ("element" in target) return matchesFrameElement(session, target.element);
  return "instance" in target && matchesFrameInstance(session, target.instance);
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
        state.cause === next[index]?.cause &&
        state.match === next[index]?.match,
    ),
  );
}
