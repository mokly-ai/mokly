import type { CanvasSectionFrame } from "../canvas-section/canvas-section.js";
import type { CanvasCell } from "../canvas-section/section-layout.js";

import type {
  CanvasExtent,
  CanvasMover,
  CanvasRect,
  CanvasView,
} from "./canvas-view.js";

/** A discrete zoom command that the canvas handle runs. */
export type CanvasCommand = "actual-size" | "fit" | "zoom-in" | "zoom-out";

/** What the host can ask of the canvas, such as from its keys or a dock. */
export interface CanvasStageHandle<
  Frame extends CanvasCell = CanvasSectionFrame,
> {
  /**
   * Apply a host move to the current layout. Pass the reader revision last
   * reported to the host to give pending reader moves priority.
   */
  applyHostView?(
    move: CanvasHostViewChange<Frame>,
    reportedReaderRevision?: number,
  ): void;
  /** Refit the stage, as the pill's Fit and Shift+1 do. */
  fit(): void;
  /**
   * Hold the hand while the pointer is over the canvas, such as while the
   * reader holds Space: a layer then covers the section, its frames
   * included, with the grab cursor, so a drag anywhere on the canvas pans it
   * and a press there selects nothing. Returns whether the canvas holds the
   * hand: it does not while the pointer is elsewhere or the canvas holds no
   * section. The hand, and a press that starts on it, stay until
   * `releaseHand`.
   */
  holdHand(): boolean;
  /**
   * Move the section by a distance in CSS pixels, as the reader, such as for
   * a wheel that a frame's document forwards, or as the host, such as to show
   * a selection above a sheet. Without a mover, the reader moves. A host move
   * does not carry to the next section, unless the reader had placed the
   * view.
   */
  panBy(dx: number, dy: number, by?: CanvasMover): void;
  /**
   * End the hand that `holdHand` started, such as when Space is released or
   * the window loses focus. A press that started on the hand ends with it,
   * moved or not, so it moves nothing more while its button stays down.
   */
  releaseHand(): void;
  /** Run a zoom command, such as one chosen by the shell's key table. */
  run(command: CanvasCommand): void;
  /** Zoom in one step about the stage's centre. */
  zoomIn(): void;
  /** Zoom out one step about the stage's centre. */
  zoomOut(): void;
  /** Show a zoom about the stage's centre, such as 1 for 100%. */
  zoomTo(zoom: number): void;
  /**
   * Multiply the zoom by a factor about the stage's centre, such as for a
   * pinch over a host's chrome, which points at no frame.
   */
  zoomBy(factor: number): void;
  /**
   * Multiply the zoom by a factor about a point of the page, in CSS pixels
   * from the viewport's top left, so the point stays in its place, as a
   * wheel or a pinch that a frame's document forwards does.
   */
  zoomAt(factor: number, clientX: number, clientY: number): void;
  /**
   * Zoom to a box of the drawn section, in CSS pixels from the viewport's
   * top left, such as the drawn selection: the largest zoom within the
   * canvas's limits at which the box fits the stage, with the box centred.
   * It is the reader's move.
   */
  zoomToBox(box: CanvasRect): void;
}

/** The handle's commands of the view, which the stage completes with its hand. */
export type CanvasViewHandle<Frame extends CanvasCell = CanvasSectionFrame> =
  Omit<CanvasStageHandle<Frame>, "holdHand" | "releaseHand">;

export interface CanvasViewCommit {
  view: CanvasView;
  extent: CanvasExtent;
  stage: CanvasRect;
  /** Increases for each reader move, even when moves cancel in one commit. */
  readerRevision: number;
}

/** A change of the view, from the shown section's extent and the stage. */
export type CanvasViewChange = (
  view: CanvasView,
  extent: CanvasExtent,
  stage: CanvasRect,
) => CanvasView;

/** Compute a host move from the displayed section without side effects. */
export type CanvasHostViewChange<Frame extends CanvasCell> = (
  view: CanvasView,
  extent: CanvasExtent,
  stage: CanvasRect,
  frames: readonly Frame[],
) => CanvasView;

/** A change to this filter counts as reader input when it refits its section. */
export interface CanvasFitFilter {
  section: string;
  filter: string;
}

interface HostMove<Frame extends CanvasCell> {
  move: CanvasHostViewChange<Frame>;
  reportedReaderRevision: number | undefined;
}

export interface CanvasViewState<Frame extends CanvasCell> {
  view: CanvasView;
  readerRevision: number;
  hostRevision: number;
  pendingHosts: readonly HostMove<Frame>[];
}

export type CanvasViewCommand<Frame extends CanvasCell> =
  | {
      source: "reader" | "layout";
      move: CanvasViewChange;
      opens?: boolean;
    }
  | {
      source: "host";
      afterCommit: number;
      request: HostMove<Frame>;
    }
  | { source: "host"; settle: number };

interface CanvasViewLayout<Frame extends CanvasCell> {
  extent: CanvasExtent;
  stage: CanvasRect;
  frames: readonly Frame[];
}

function applyHost<Frame extends CanvasCell>(
  state: CanvasViewState<Frame>,
  layout: CanvasViewLayout<Frame>,
  request: HostMove<Frame>,
): CanvasViewState<Frame> {
  const { extent, stage, frames } = layout;
  const view = request.move(state.view, extent, stage, frames);
  return view === state.view
    ? state
    : { ...state, view, hostRevision: state.hostRevision + 1 };
}

export function applyCanvasCommand<Frame extends CanvasCell>(
  state: CanvasViewState<Frame>,
  command: CanvasViewCommand<Frame>,
  layout: CanvasViewLayout<Frame>,
): CanvasViewState<Frame> {
  if (command.source === "host") {
    if ("settle" in command) {
      const [request, ...pendingHosts] = state.pendingHosts;
      if (!request || state.hostRevision !== command.settle) return state;
      return applyHost({ ...state, pendingHosts }, layout, request);
    }
    const { afterCommit, request } = command;
    const { reportedReaderRevision } = request;
    if (
      reportedReaderRevision !== undefined &&
      state.readerRevision > reportedReaderRevision
    )
      return state;
    // A second host move waits for the first to commit. A reader move can
    // still discard it, including when all three commands are in one batch.
    if (state.hostRevision > afterCommit || state.pendingHosts.length > 0)
      return { ...state, pendingHosts: [...state.pendingHosts, request] };
    return applyHost(state, layout, request);
  }

  const before = state.view;
  const view = command.move(before, layout.extent, layout.stage);
  const reader =
    command.source === "reader" &&
    (command.opens ||
      before.zoom !== view.zoom ||
      before.x !== view.x ||
      before.y !== view.y);
  if (view === before && !reader && !command.opens) return state;
  let pendingHosts = state.pendingHosts;
  if (command.opens) pendingHosts = [];
  else if (reader && pendingHosts.length > 0)
    pendingHosts = pendingHosts.filter(
      (request) => request.reportedReaderRevision === undefined,
    );
  return {
    ...state,
    view,
    readerRevision: state.readerRevision + (reader ? 1 : 0),
    pendingHosts,
  };
}
