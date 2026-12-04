import type {
  CanvasExtent,
  CanvasRect,
  CanvasStageHandle,
  CanvasView,
} from "@mokly/ui/canvas-stage";

import { sameJsonValue } from "../catalogue/json_values.js";
import type { StageView, StageViewEvent } from "../host/types.js";

import {
  drawnOrigin,
  readStageView,
  stageMove,
  type StageFrame,
  type StageLayout,
  type StageMove,
} from "./canvas_stage_geometry.js";
import type { FramesSchemes } from "./frames_filter.js";

export interface StageSection {
  compact: boolean;
  fitKey: string;
  frames: readonly StageFrame[];
  path: string;
  schemes: FramesSchemes;
  snapshotId: string | undefined;
  useCaseAxes: string | undefined;
  viewportFilterRevision: number | undefined;
}

interface StageSample extends StageLayout {
  section: StageSection;
}

interface CanvasSample {
  extent: CanvasExtent;
  view: CanvasView;
}

function sameEntry(first: StageSection, second: StageSection): boolean {
  return first.path === second.path && first.snapshotId === second.snapshotId;
}

function sameSection(first: StageSection, second: StageSection): boolean {
  return (
    sameEntry(first, second) &&
    first.fitKey === second.fitKey &&
    first.compact === second.compact
  );
}

function sameRoom(first: CanvasRect, second: CanvasRect): boolean {
  return (
    first.left === second.left &&
    first.top === second.top &&
    first.width === second.width &&
    first.height === second.height
  );
}

function matchesMove(view: CanvasView, move: StageMove): boolean {
  const origin = drawnOrigin(view);
  return (
    Math.abs(view.zoom - move.zoom) <= Number.EPSILON * move.zoom &&
    (!move.origin || (origin.x === move.origin.x && origin.y === move.origin.y))
  );
}

function readerMoved(previous: StageSample, next: StageSample): boolean {
  const before = previous.section;
  const after = next.section;
  if (
    !sameEntry(before, after) ||
    before.compact !== after.compact ||
    !sameRoom(previous.room, next.room)
  )
    return false;
  if (before.fitKey !== after.fitKey) {
    return (
      (before.schemes !== after.schemes ||
        before.useCaseAxes !== after.useCaseAxes ||
        before.viewportFilterRevision !== after.viewportFilterRevision) &&
      !sameJsonValue(readStageView(previous), readStageView(next))
    );
  }
  return (
    previous.extent === next.extent &&
    (previous.view.zoom !== next.view.zoom ||
      Math.round(previous.view.x) !== Math.round(next.view.x) ||
      Math.round(previous.view.y) !== Math.round(next.view.y))
  );
}

/** Read committed canvas views and apply host commands through the UI handle. */
export class CanvasStageView {
  section: StageSection;
  private canvasView: CanvasSample | undefined;
  private committed: StageSample | undefined;
  private readerPending = false;
  private applying: { move: StageMove; section: StageSection } | undefined;
  private readonly queued: StageView[] = [];

  constructor(
    section: StageSection,
    private readonly stage: HTMLElement,
    private readonly canvas: HTMLElement,
    private readonly handle: CanvasStageHandle,
    private readonly reportsView: () => boolean,
  ) {
    this.section = section;
  }

  update(view: CanvasView, extent: CanvasExtent): void {
    const changed = view !== this.canvasView?.view;
    this.canvasView = { view, extent };
    const previous = this.committed;
    const current = this.layout();
    // The section's tracks can arrive before the canvas commits its refit.
    if (
      !changed &&
      previous &&
      current &&
      (view.fitted || !sameSection(previous.section, current.section))
    )
      return;
    this.committed = current;
    if (!changed) return;
    const applying = this.applying;
    this.applying = undefined;
    const sameTarget = applying && sameSection(applying.section, this.section);
    if (
      !(sameTarget && matchesMove(view, applying.move)) &&
      previous &&
      current &&
      readerMoved(previous, current) &&
      this.reportsView()
    )
      this.readerPending = true;
    if (this.readerPending || (applying && !sameTarget)) {
      this.queued.length = 0;
      return;
    }
    while (!this.applying && this.queued.length > 0) {
      const target = this.queued.shift();
      if (target) this.setView(target);
    }
  }

  layout(): StageSample | undefined {
    if (!this.canvasView) return;
    const { clientWidth: width, clientHeight: height } = this.stage;
    if (width <= 0 || height <= 0) return;
    return {
      ...this.canvasView,
      frames: this.section.frames,
      room: {
        left: this.stage.offsetLeft,
        top: this.stage.offsetTop,
        width,
        height,
      },
      section: this.section,
    };
  }

  readView(): StageViewEvent | undefined {
    const layout = this.layout();
    const previous = this.committed;
    // A resize can be visible to the DOM before the canvas commits its refit.
    if (
      layout?.view.fitted &&
      previous?.view === layout.view &&
      (previous.room.width !== layout.room.width ||
        previous.room.height !== layout.room.height)
    )
      return undefined;
    this.committed = layout;
    const reader = this.readerPending;
    this.readerPending = false;
    if (!layout) return { view: null, reader: false };
    return { view: readStageView(layout), reader };
  }

  setView(target: StageView): void {
    if (this.readerPending && this.reportsView()) return;
    this.readerPending = false;
    const layout = this.layout();
    if (!layout) return;
    if (this.applying) {
      this.queued.push(target);
      return;
    }
    const move = stageMove(layout, target);
    if (!move) return;
    const { origin, zoom } = move;
    if (!origin) {
      this.applying = { move, section: this.section };
      this.handle.zoomTo(zoom);
      return;
    }
    const current = drawnOrigin(layout.view);
    const bounds = this.canvas.getBoundingClientRect();
    const factor = zoom / layout.view.zoom;
    this.applying = {
      move,
      section: this.section,
    };
    // Zoom about the drawn origin to keep it fixed. Pan the target point to the centre.
    this.handle.zoomAt(factor, bounds.left + current.x, bounds.top + current.y);
    this.handle.panBy(origin.x - current.x, origin.y - current.y);
  }
}
