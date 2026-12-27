import type {
  CanvasStageHandle,
  CanvasView,
  CanvasViewCommit,
} from "@mokly/ui/canvas-stage";

import { sameJsonValue } from "../catalogue/json_values.js";
import type {
  FrameRef,
  StageView,
  StageViewEvent,
  StageViewOptions,
} from "../host/presence.js";

import {
  readFrameView,
  readStageView,
  stageCentre,
  stageMove,
  type Point,
  type StageFrame,
  type StageFrameGeometry,
  type StageLayout,
} from "./canvas_stage_geometry.js";

/** A host's view on the stage, with what the stage measured as it took it. */
interface GivenView {
  view: StageView;
  /** The point of the nearest frame. */
  nearest: StageView | null;
  /** The point of the view's own frame, or null when only its zoom applied. */
  own: StageView | null;
  readerRevision: number;
}

/**
 * Read committed canvas views and apply host commands through the UI handle.
 *
 * The canvas draws a host's view on whole pixels, so a point measured from the
 * drawing can differ from the host's. While the reader moves nothing and the
 * measured points stay as the host's view left them, the stage reports that
 * view itself. So stages that pass on each other's views in a ring come to rest.
 */
export class CanvasStageView {
  private commit: CanvasViewCommit | undefined;
  /** The host's view behind each canvas view that a host command made. */
  private readonly targets = new WeakMap<CanvasView, StageView>();
  private given: GivenView | undefined;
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
    const target =
      commit.view === this.commit?.view
        ? undefined
        : this.targets.get(commit.view);
    this.commit = commit;
    const layout = this.layout();
    if (target && layout)
      this.given = {
        view: target,
        nearest: readStageView(layout),
        own: readFrameView(layout, target.frame),
        readerRevision: commit.readerRevision,
      };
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
      ? { view: this.stageView(layout), reader }
      : { view: null, reader: false };
  }

  /** The host's view while the stage still shows it, else the measured one. */
  private stageView(layout: StageLayout): StageView | null {
    const nearest = readStageView(layout);
    const { given } = this;
    if (!given) return nearest;
    const own = readFrameView(layout, given.view.frame);
    if (
      own !== null &&
      given.readerRevision === this.commit?.readerRevision &&
      sameJsonValue(given.nearest, nearest) &&
      sameJsonValue(given.own, own)
    )
      return { ...own, x: given.view.x, y: given.view.y };
    return nearest;
  }

  setView(target: StageView, options?: StageViewOptions): void {
    const exactFrame = options?.exactFrame === true;
    this.handle.applyHostView?.(
      (view, extent, room, frames) => {
        const layout = { view, extent, room, frames };
        const moved = stageMove(layout, target, exactFrame);
        this.targets.set(moved, { ...target, frame: { ...target.frame } });
        return moved;
      },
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
