import type { CanvasSectionFrame } from "@mokly/ui/canvas-section";
import {
  ZOOM_MAX,
  ZOOM_MIN,
  zoomAbout,
  type CanvasExtent,
  type CanvasRect,
  type CanvasView,
} from "@mokly/ui/canvas-stage";

import type { FrameRef, StageView } from "../host/presence.js";

import type { CanvasFramePlan } from "./canvas_frames.js";

export interface StageFrame extends CanvasSectionFrame {
  frame: FrameRef;
  /** The title of the frame's entry, which the reports of the stage name. */
  title?: string;
  /** A current document can take part when its session reports its pointer. */
  current?: true;
}
export type StageFrameGeometry = Omit<StageFrame, "key" | "node">;

export function stageFrameRef(plan: CanvasFramePlan): FrameRef {
  return {
    screenPath: plan.entry.path,
    viewport: plan.viewport,
    colorScheme:
      plan.preview?.colorScheme ?? plan.view?.colorScheme ?? plan.scheme,
    ...(plan.step ? { stepIndex: plan.step.index } : {}),
  };
}

export function sameFrameRef(first: FrameRef, second: FrameRef): boolean {
  return (
    first.screenPath === second.screenPath &&
    first.viewport === second.viewport &&
    first.colorScheme === second.colorScheme &&
    first.stepIndex === second.stepIndex
  );
}

/**
 * The plan of a frame that shows its own view: no plan without a view, and no
 * step that shows its Light view in the place of a missing dark one.
 */
export function framePlan<Plan extends CanvasFramePlan>(
  plans: readonly Plan[],
  frame: FrameRef,
): Plan | undefined {
  return plans.find(
    (plan) =>
      (plan.preview ?? plan.view) !== undefined &&
      sameFrameRef(stageFrameRef(plan), frame),
  );
}

export interface Point {
  x: number;
  y: number;
}

export interface FrameArea extends CanvasRect {
  frame: FrameRef;
  current: boolean;
  title?: string;
}

export interface StageLayout {
  extent: CanvasExtent;
  frames: readonly StageFrameGeometry[];
  room: CanvasRect;
  view: CanvasView;
}

export function stageCentre(room: CanvasRect): Point {
  return { x: room.left + room.width / 2, y: room.top + room.height / 2 };
}

export function drawnOrigin(view: Point): Point {
  return { x: Math.round(view.x), y: Math.round(view.y) };
}

function trackPositions(tracks: CanvasExtent["columns"], zoom: number) {
  let start = 0;
  return tracks.map((track) => {
    const length = "fixed" in track ? track.fixed : track.scaled * zoom;
    const position = { start, length };
    start += length;
    return position;
  });
}

/** The frame areas in section coordinates, including its fixed gaps. */
export function frameAreas(
  { extent, frames }: StageLayout,
  zoom: number,
): FrameArea[] {
  const columns = trackPositions(extent.columns, zoom);
  const rows = trackPositions(extent.rows, zoom);
  return frames.flatMap((cell) => {
    if (cell.hidden) return [];
    const column = columns[cell.column * 2 + 1];
    const row = rows[cell.row * 2 + 1];
    if (!column || !row) return [];
    const width = cell.width === undefined ? column.length : cell.width * zoom;
    const height = cell.height === undefined ? row.length : cell.height * zoom;
    if (width <= 0 || height <= 0) return [];
    return [
      {
        frame: cell.frame,
        current: cell.current === true,
        ...(cell.title === undefined ? {} : { title: cell.title }),
        left: column.start,
        top: row.start,
        width,
        height,
      },
    ];
  });
}

export function pointInArea(point: Point, area: CanvasRect): boolean {
  return (
    point.x >= area.left &&
    point.x <= area.left + area.width &&
    point.y >= area.top &&
    point.y <= area.top + area.height
  );
}

export function nearestArea<Area extends CanvasRect>(
  areas: readonly Area[],
  point: Point,
): { area: Area; point: Point } | undefined {
  let nearest: { area: Area; point: Point } | undefined;
  let distance = Infinity;
  for (const area of areas) {
    const x = Math.min(area.left + area.width, Math.max(area.left, point.x));
    const y = Math.min(area.top + area.height, Math.max(area.top, point.y));
    const next = Math.hypot(point.x - x, point.y - y);
    if (next >= distance) continue;
    nearest = { area, point: { x, y } };
    distance = next;
  }
  return nearest;
}

function namesOf({ title }: FrameArea): Pick<StageView, "names"> {
  return title === undefined ? {} : { names: { screen: title } };
}

/** The first area of a frame that the canvas shows. */
export function shownFrame(
  layout: StageLayout,
  frame: FrameRef,
): FrameArea | undefined {
  return frameAreas(layout, layout.view.zoom).find((area) =>
    sameFrameRef(area.frame, frame),
  );
}

/**
 * The view that the stage reports: the host's `given` view while the stage
 * still shows it, else the point of the nearest frame under the centre of the
 * drawn stage.
 */
export function readStageView(
  layout: StageLayout,
  given?: StageView,
): StageView | null {
  const { room, view } = layout;
  const named = given && shownFrame(layout, given.frame);
  if (named)
    return {
      frame: given.frame,
      zoom: view.zoom,
      x: given.x,
      y: given.y,
      ...namesOf(named),
    };
  const centre = stageCentre(room);
  const origin = drawnOrigin(view);
  const point = { x: centre.x - origin.x, y: centre.y - origin.y };
  const nearest = nearestArea(frameAreas(layout, view.zoom), point);
  if (!nearest) return null;
  const { frame, left, top } = nearest.area;
  return {
    frame,
    zoom: view.zoom,
    x: (point.x - left) / view.zoom,
    y: (point.y - top) / view.zoom,
    ...namesOf(nearest.area),
  };
}

/**
 * The canvas view that a host's view asks for: its point of its frame stands
 * at `centre`, which is the stage's centre unless a sheet covers it.
 */
export function stageMove(
  layout: StageLayout,
  target: StageView,
  exactFrame: boolean,
  centre: Point = stageCentre(layout.room),
): CanvasView {
  const { extent, view } = layout;
  const zoom = Number.isNaN(target.zoom)
    ? ZOOM_MIN
    : Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, target.zoom));
  const drawn = drawnOrigin(view);
  const shown = frameAreas(layout, view.zoom);
  const candidates = shown.filter((area) =>
    sameFrameRef(area.frame, target.frame),
  );
  const anchor = nearestArea(candidates, {
    x: centre.x - drawn.x,
    y: centre.y - drawn.y,
  });
  // A host's move ends the fit, and keeps a view that the reader placed as
  // the reader's, as the canvas's own host moves do.
  const placedBy = view.placedBy === "reader" ? "reader" : "host";
  if (!anchor)
    return exactFrame || zoom === view.zoom
      ? view
      : { ...zoomAbout(view, extent, zoom, centre), placedBy };
  // Comparison panes can share a frame reference. Keep the pane nearest the centre.
  const projected = frameAreas(layout, zoom)[shown.indexOf(anchor.area)];
  if (!projected) return view;
  const origin = drawnOrigin({
    x: centre.x - projected.left - target.x * zoom,
    y: centre.y - projected.top - target.y * zoom,
  });
  if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y)) return view;
  if (zoom === view.zoom && origin.x === drawn.x && origin.y === drawn.y)
    return view;
  return { ...origin, zoom, placedBy };
}
