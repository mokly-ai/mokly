import type { RefObject } from "react";

import type { FrameRef, StagePointer } from "../host/presence.js";

import { framePagePoint } from "./canvas_input.js";
import {
  drawnOrigin,
  frameAreas,
  nearestArea,
  pointInArea,
  type FrameArea,
  type Point,
  type StageLayout,
} from "./canvas_stage_geometry.js";
import { framePartHolds } from "./component_geometry.js";
import type {
  FramePointerEvent,
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

type Hover =
  | { kind: "canvas"; point: Point }
  | {
      kind: "frame";
      element: HTMLIFrameElement;
      point: Point;
      sample?: FramePointerEvent;
    };

/** A frame that takes part in pointers, with its latest pointer report. */
export interface ParticipatingArea extends FrameArea {
  sample: FramePointerEvent;
  session: ShellFrameSession;
}

function frameKey(frame: FrameRef): string {
  return JSON.stringify([
    frame.screenPath,
    frame.viewport,
    frame.colorScheme,
    frame.stepIndex,
  ]);
}

function pointerSessionKey(session: ShellFrameSession): string | undefined {
  const { entryPath, viewport, colorScheme, stepIndex } = session.identity;
  if (!colorScheme) return;
  return JSON.stringify([entryPath, viewport, colorScheme, stepIndex]);
}

/**
 * The frames of a stage that take part in pointers: the current frames
 * whose ready session reported its pointer and its scroll.
 */
export function participatingAreas(
  areas: readonly FrameArea[],
  sessions: readonly ShellFrameSession[],
  stage: RefObject<HTMLElement | null>,
): ParticipatingArea[] {
  const byFrame = new Map<string, ShellFrameSession>();
  for (const session of sessions) {
    if (session.layout?.stage !== stage || session.controller.signal.aborted)
      continue;
    const key = pointerSessionKey(session);
    if (key) byFrame.set(key, session);
  }
  return areas.flatMap((area) => {
    const session = area.current
      ? byFrame.get(frameKey(area.frame))
      : undefined;
    if (!session?.pointer || session.status !== "ready") return [];
    return [{ ...area, session, sample: session.pointer }];
  });
}

function viewportPoint(
  sample: FramePointerEvent | undefined,
): Point | undefined {
  if (!sample || sample.x === null || sample.y === null) return;
  return { x: sample.x - sample.scrollX, y: sample.y - sample.scrollY };
}

function samePoint(first: Point, second: Point | undefined): boolean {
  // Removing scroll from document coordinates can introduce rounding noise.
  return (
    second !== undefined &&
    Math.abs(first.x - second.x) < 1e-9 &&
    Math.abs(first.y - second.y) < 1e-9
  );
}

function canvasPointer(
  areas: readonly FrameArea[],
  participating: readonly ParticipatingArea[],
  zoom: number,
  point: Point,
): StagePointer | null {
  const over = areas.find((area) => pointInArea(point, area));
  if (over && !participating.some((area) => area.frame === over.frame))
    return null;
  const nearest = nearestArea(participating, point);
  if (!nearest) return null;
  const { area, point: edge } = nearest;
  return {
    frame: area.frame,
    x: (edge.x - area.left) / zoom + area.sample.scrollX,
    y: (edge.y - area.top) / zoom + area.sample.scrollY,
    dx: point.x - edge.x,
    dy: point.y - edge.y,
  };
}

function stagePointer(
  hover: Hover,
  point: Point,
  areas: readonly FrameArea[],
  participating: readonly ParticipatingArea[],
  zoom: number,
): StagePointer | null | undefined {
  if (hover.kind === "frame") {
    const area = participating.find(
      ({ session }) => session.element === hover.element,
    );
    // A page that holds a drag still reports a pointer past the part of its
    // frame that shows, which can end before the iframe's own box.
    if (area && framePartHolds(hover.element, hover.point)) {
      const { sample } = hover;
      // The host hears entry before the document's first report at that point.
      if (!sample) return undefined;
      if (sample !== area.sample || sample.x === null || sample.y === null)
        return null;
      const screen = framePagePoint(hover.element, {
        x: sample.x - sample.scrollX,
        y: sample.y - sample.scrollY,
      });
      if (samePoint(hover.point, screen))
        return { frame: area.frame, x: sample.x, y: sample.y, dx: 0, dy: 0 };
    }
  }
  return canvasPointer(areas, participating, zoom, point);
}

/** Give the parent precedence when a late frame report arrives after an exit. */
export function bindStagePointer(
  canvas: HTMLElement,
  stageRef: RefObject<HTMLElement | null>,
  registry: ShellFrameRegistry | undefined,
  refresh: () => void,
) {
  let hover: Hover | null = null;
  const move = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    const element = event.target;
    const point = { x: event.clientX, y: event.clientY };
    hover =
      element instanceof HTMLIFrameElement
        ? hover?.kind === "frame" && hover.element === element
          ? hover
          : { kind: "frame", element, point }
        : { kind: "canvas", point };
    refresh();
  };
  const leave = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    hover = null;
    refresh();
  };
  canvas.addEventListener("pointerover", move, true);
  canvas.addEventListener("pointermove", move, true);
  canvas.addEventListener("pointerleave", leave);
  const stop = registry?.subscribeEvents((session, event, arrival) => {
    if (event.type !== "canvas-pointer" || session.layout?.stage !== stageRef)
      return;
    if (hover?.kind === "frame" && hover.element === session.element) {
      const viewport = viewportPoint(event);
      // A scroll-only report repeats the previous viewport point. Keep the
      // last pointer input in host coordinates while the canvas moves.
      const point =
        viewport && !samePoint(viewport, viewportPoint(arrival.previousPointer))
          ? framePagePoint(session.element, viewport)
          : hover.point;
      hover = { ...hover, point, sample: event };
    }
    refresh();
  });
  const changed = registry?.subscribe(refresh);
  return {
    read(layout: StageLayout | undefined): StagePointer | null | undefined {
      const stage = stageRef.current;
      if (!stage || !layout || !hover || !registry) return null;
      if (!pointInArea(hover.point, stage.getBoundingClientRect())) return null;
      const { view } = layout;
      const areas = frameAreas(layout, view.zoom);
      const participating = participatingAreas(
        areas,
        registry.values(),
        stageRef,
      );
      const origin = drawnOrigin(view);
      const canvasBounds = canvas.getBoundingClientRect();
      const point = {
        x: hover.point.x - canvasBounds.left - origin.x,
        y: hover.point.y - canvasBounds.top - origin.y,
      };
      return stagePointer(hover, point, areas, participating, view.zoom);
    },
    dispose() {
      stop?.();
      changed?.();
      canvas.removeEventListener("pointerover", move, true);
      canvas.removeEventListener("pointermove", move, true);
      canvas.removeEventListener("pointerleave", leave);
    },
  };
}
