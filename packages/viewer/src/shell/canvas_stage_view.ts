import type {
  CanvasStageHandle,
  CanvasViewCommit,
} from "@mokly/ui/canvas-stage";

import type {
  FrameRef,
  StageView,
  StageViewEvent,
  StageViewOptions,
} from "../host/presence.js";

import {
  readStageView,
  stageCentre,
  stageMove,
  type Point,
  type StageFrame,
  type StageFrameGeometry,
  type StageLayout,
} from "./canvas_stage_geometry.js";

/** Read committed canvas views and apply host commands through the UI handle. */
export class CanvasStageView {
  private commit: CanvasViewCommit | undefined;
  private reportedReaderRevision: number;

  constructor(
    public frames: readonly StageFrameGeometry[],
    private readonly handle: CanvasStageHandle<StageFrame>,
    private readonly reportsView: () => boolean,
    initial: CanvasViewCommit | undefined,
    /** How far the middle of the canvas above the sheet stands below the stage's centre. */
    private readonly sheetOffset: () => number,
  ) {
    this.commit = initial;
    this.reportedReaderRevision = initial?.readerRevision ?? 0;
  }

  update(commit: CanvasViewCommit): void {
    this.commit = commit;
    if (!this.reportsView())
      this.reportedReaderRevision = commit.readerRevision;
  }

  layout(): StageLayout | undefined {
    if (!this.commit) return;
    const { extent, view, stage: room } = this.commit;
    if (room.width <= 0 || room.height <= 0) return;
    return { extent, frames: this.frames, room, view };
  }

  readView(): StageViewEvent {
    const revision = this.commit?.readerRevision ?? 0;
    const reader = revision !== this.reportedReaderRevision;
    this.reportedReaderRevision = revision;
    const layout = this.layout();
    return layout
      ? { view: readStageView(layout), reader }
      : { view: null, reader: false };
  }

  setView(target: StageView, options?: StageViewOptions): void {
    const exactFrame = options?.exactFrame === true;
    this.handle.applyHostView?.(
      (view, extent, room, frames) =>
        stageMove({ view, extent, room, frames }, target, exactFrame),
      this.reportsView() ? this.reportedReaderRevision : undefined,
    );
  }

  /**
   * Place a point of a shown frame where the reader sees it: at the stage's
   * centre, or above the sheet's place in the compact layout. The reader asked
   * for the point, so the move also follows a reader move without a report.
   */
  showPoint(frame: FrameRef, point: Point): void {
    const offset = this.sheetOffset();
    this.handle.applyHostView?.((view, extent, room, frames) => {
      const { x, y } = stageCentre(room);
      return stageMove(
        { view, extent, room, frames },
        { frame, zoom: view.zoom, ...point },
        true,
        { x, y: y + offset },
      );
    });
  }
}
