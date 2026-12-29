import type { ComponentProps, ReactNode, Ref } from "react";

import type {
  CanvasSection,
  CanvasSectionFrame,
} from "../canvas-section/canvas-section.js";
import type { ZoomPillControl } from "../canvas-zoom-pill/canvas-zoom-pill.js";
import type { KeyHints } from "../key-tooltip/key-tooltip.js";

import type {
  CanvasFitFilter,
  CanvasStageHandle,
  CanvasViewCommit,
} from "./canvas-view-command.js";
import type { CanvasExtent, CanvasView } from "./canvas-view.js";
import type { CanvasKeptView } from "./use-canvas-view.js";

/** The section that the canvas holds: a `CanvasSection` less the sizes that the canvas sets. */
export type CanvasStageSection<
  Frame extends CanvasSectionFrame = CanvasSectionFrame,
> = Omit<
  ComponentProps<typeof CanvasSection>,
  "padding" | "reading" | "frames"
> & {
  frames: readonly Frame[];
};

export interface CanvasStageProps<Frame extends CanvasSectionFrame> {
  /** Receives the canvas, which clips the frames and their highlights. */
  canvasRef?: Ref<HTMLDivElement> | undefined;
  /**
   * Hold the section where Fit places it, such as one document to read. The
   * canvas then has no zoom pill, nothing pans or zooms it, also through the
   * handle, and the wheel goes to `onScroll`.
   */
  fixed?: boolean | undefined;
  /**
   * Names the shown section. A new name fits the stage again, as when
   * another entry opens or the shown frames change.
   */
  fitKey?: string | undefined;
  /** Identifies a reader's filter within the section that it can refit. */
  fitFilter?: CanvasFitFilter | undefined;
  /**
   * Whether the zoom pill's controls are buttons, as they are by default. A
   * static depiction that runs no script sets `false`, which draws each
   * control as a picture of itself.
   */
  interactive?: boolean;
  /**
   * Whether a shown frame of the section is late. The canvas then holds one
   * status for assistive technology, `Loading preview…`, out of sight. The
   * status stays in the page while nothing is late, so that its text change
   * is announced.
   */
  loading?: boolean | undefined;
  /**
   * Gives the view that the reader left, such as on the entry before a link
   * opened this one. The canvas asks as a section opens, and the section
   * keeps that view when its tracks are the same; otherwise it fits.
   */
  keptView?: (() => CanvasKeptView | undefined) | undefined;
  /**
   * The keys of the zoom pill's buttons and of the Keyboard shortcuts
   * button, which their tooltips name.
   */
  keyHints?: KeyHints<ZoomPillControl | "keys"> | undefined;
  /**
   * Receives each press of the Keyboard shortcuts button, which stands at
   * the right of the zoom pill or by itself on a fixed canvas. Without it,
   * the canvas shows no button.
   */
  onKeys?: (() => void) | undefined;
  /**
   * Hears of each click on the empty canvas, around the frames and away
   * from every control, whose press also started there and that no drag
   * made, such as to clear a selection.
   */
  onEmptyClick?: (() => void) | undefined;
  /**
   * Hears of each vertical wheel distance over a `fixed` canvas, in CSS
   * pixels, to scroll the document. A document that takes its own wheel, as
   * a frame's does, scrolls without it.
   */
  onScroll?: ((deltaY: number) => void) | undefined;
  /**
   * Hears of each pan, zoom and Fit, with the shown section's tracks, such
   * as to measure frames again or to keep the view for the next section.
   * It hears nothing before the stage is measured.
   */
  onViewChange?: ((view: CanvasView, extent: CanvasExtent) => void) | undefined;
  /** Receives the committed canvas geometry and its reader revision. */
  onViewCommit?: ((commit: CanvasViewCommit) => void) | undefined;
  /**
   * What the canvas draws over its section in the box of its stage, such as
   * other people's pointers at points of the stage. It takes no press, and
   * the zoom pill stands over it.
   */
  overlay?: ReactNode;
  /** Receives the handle with Fit and the zoom steps. */
  ref?: Ref<CanvasStageHandle<Frame>> | undefined;
  /** Whether it is the routed entry's stage, which a host finds by `data-mokly-stage`. */
  routed?: boolean;
  /** The section on the canvas. Without one, the canvas shows no zoom pill. */
  section?: CanvasStageSection<Frame> | undefined;
  /**
   * Receives the stage's invisible box: the canvas between the floating
   * panels and above the zoom pill, to which a host clips its markers.
   */
  stageRef?: Ref<HTMLDivElement> | undefined;
  /**
   * The view of a canvas that runs no script, such as a static mockup's,
   * which cannot measure its stage: the zoom and the canvas position of the
   * section's top left, such as the view that `fitView` gives on the stage
   * that the host knows. The canvas draws it in place of its own view.
   */
  view?: Pick<CanvasView, "x" | "y" | "zoom"> | undefined;
}
