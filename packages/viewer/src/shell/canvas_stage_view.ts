import type {
  CanvasStageHandle,
  CanvasViewCommit,
} from "@mokly/ui/canvas-stage";

import type {
  StageView,
  StageViewEvent,
  StageViewOptions,
} from "../host/presence.js";

import {
  readStageView,
  stageMove,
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
}
