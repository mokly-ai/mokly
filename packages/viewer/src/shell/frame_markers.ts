/** Host marker placement over registry-owned frame sessions. */

import { intersectRectangles } from "@mokly/frame/internal";

import type { MarkerState, ViewerEvents } from "../host/types.js";

import { visibleFrameBox } from "./component_geometry.js";
import {
  frameHasInstance,
  matchesFrameInstance,
  validFrameUsage,
} from "./frame_instances.js";
import {
  markerElementDemand,
  sameMarkerTarget,
  sameMarkerTargets,
} from "./frame_marker_elements.js";
import { measureMarker, showsScope } from "./frame_marker_measurement.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import type { MarkerTarget, MarkerTargets } from "./host_targets.js";
import { markerCause, type MissingViewCause } from "./marker_cause.js";
import { markerRect, markerStatus } from "./marker_geometry.js";
import type { MarkerPart } from "./marker_reveal.js";
import type { MarkerPlacement, MarkerStore } from "./marker_store.js";

/** Match host markers to authenticated shell-frame geometry. */
export class ShellFrameMarkers {
  private targets: readonly MarkerTarget[] = [];
  private lastStates: readonly MarkerState[] | undefined;
  /**
   * The last placements, each with the latest state of its target. The store
   * keeps an older one when a new state draws the same.
   */
  private placed: readonly MarkerPlacement[] = [];
  /** Whether each of the current targets had a state in one evaluation. */
  private settled = false;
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
    this.settled = false;
    this.pass += 1;
    if (invalid) {
      this.invalid = true;
      this.placed = [];
      this.store.set([]);
      this.report(new Error("Marker ids must be unique."));
      return;
    }
    this.invalid = false;
    if (!targets.length) {
      this.publish([], true);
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

  /** A marker's part in the frame that shows its scope, as it measures now. */
  part(id: string): MarkerPart | undefined {
    const target = this.invalid
      ? undefined
      : this.targets.find((candidate) => candidate.id === id);
    if (!target || "unavailable" in target) return undefined;
    const session = this.sessions().find((frame) => showsScope(frame, target));
    if (!session || !validFrameUsage(session)) return undefined;
    const measurement = measureMarker(this.registry, session, target);
    return measurement?.present
      ? {
          boxes: measurement.boxes,
          pending: measurement.pending,
          session,
          target,
        }
      : undefined;
  }

  /**
   * Place each marker. A marker whose measurement is pending holds no other
   * marker. It keeps its last placement when that placement is of its current
   * target, and has none otherwise. The first states of a list of targets wait
   * until every marker has one. An error callback can start a new evaluation or
   * dispose of the viewer, and this one then publishes nothing.
   */
  private evaluate(): void {
    if (!this.initialized || this.disposed || this.invalid) return;
    const pass = ++this.pass;
    const layer = this.layer();
    const placements: MarkerPlacement[] = [];
    const sessions = this.sessions();
    let complete = true;
    for (const target of this.targets) {
      const session = sessions.find((candidate) =>
        showsScope(candidate, target),
      );
      const usageReady = Boolean(session && validFrameUsage(session));
      const measurement =
        session && usageReady
          ? measureMarker(this.registry, session, target)
          : undefined;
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
        const kept = this.placed.find((placement) =>
          sameMarkerTarget(placement.target, target),
        );
        if (kept) placements.push(kept);
        complete &&= this.settled;
        continue;
      }
      if (complete && measurement?.failure) {
        this.reportMeasurement(
          `${"element" in target ? "element" : "instance"}:${measurement.failure.cycle}`,
          measurement.failure.error,
        );
        if (pass !== this.pass) return;
      }
      placements.push({
        id: target.id,
        status,
        target,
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
    this.publish(placements, complete);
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

  private publish(
    placements: readonly MarkerPlacement[],
    complete: boolean,
  ): void {
    this.placed = placements;
    this.store.set(placements);
    if (!complete) return;
    this.settled = true;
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
