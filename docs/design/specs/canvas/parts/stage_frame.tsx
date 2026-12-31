import type { ReactNode } from "react";

import { canvasFrame } from "../../library/canvas/canvas-frame.js";
import { optional, useDesignInstance } from "../../library/composition.js";

import type { CanvasEntry } from "./entries.js";
import { FrameLabels } from "./frame_labels.js";
import type { CanvasFrameSpec } from "./frames.js";
import { lateState } from "./late_frames.js";
import { SelectionMarks, type DrawnSelection } from "./selection.js";

/**
 * A frame's part in the stage's active frame: the active frame, a frame that
 * dims while another frame is active, or `undefined` while no frame is
 * active.
 */
export type FrameActiveState = "active" | "dimmed" | undefined;

/**
 * What lies over a frame: the marks of its drawn selection, under the other
 * marks that the stage gives the frame.
 */
function frameOverlay(
  selection: DrawnSelection | undefined,
  overlay: ReactNode,
): ReactNode {
  if (selection === undefined) return overlay;
  const drawn = <SelectionMarks selection={selection} />;
  return overlay === undefined || overlay === null ? (
    drawn
  ) : (
    <>
      {drawn}
      {overlay}
    </>
  );
}

/**
 * One frame of the stage, holding its sketch and what lies over it, in a
 * slot that draws no box of its own. The frame that holds the drawn
 * selection lights its label. The sketch's highlight labels open the
 * selections that the shown entry's records give in this frame's view. The
 * instance whose selection the frame draws has no label, because the
 * selection's name tag takes its place. The Frames filter hides the slot, so
 * a frame that the filter turns off stays hidden whatever rule shows the
 * frame, such as the compact frame picker's. While another frame of the
 * stage is active, the frame dims. The slot of the active frame is marked,
 * so the stage's sheet clears the dimming while the filter hides it. A late
 * frame keeps the page that it still shows, or holds no page before its
 * first one.
 */
export function StageFrame({
  active,
  entry,
  frame,
  frames,
  overlay,
  selection,
  zoom,
}: {
  /** The frame's part in the stage's active frame. */
  active: FrameActiveState;
  entry: CanvasEntry;
  frame: CanvasFrameSpec;
  /** The stage's frames, which the highlight labels' targets read. */
  frames: readonly CanvasFrameSpec[];
  overlay: ReactNode;
  /** The selection that the frame draws, if any. */
  selection: DrawnSelection | undefined;
  zoom: number;
}) {
  const viewport =
    frame.kind === "desktop" || frame.kind === "mobile"
      ? frame.kind
      : undefined;
  return (
    <div
      className="cv-frame-slot"
      data-cv-active={active === "active" ? "" : undefined}
      data-cv-scheme={frame.scheme}
      data-cv-viewport={viewport}
    >
      <canvasFrame.Component
        moklyInstance={useDesignInstance(`frame-${frame.id}`)}
        kind={frame.kind}
        scheme={frame.scheme}
        label={frame.label}
        entry={entry.slug}
        width={frame.width}
        height={frame.height}
        zoom={zoom / 100}
        {...optional("compare", frame.compare)}
        {...optional("side", frame.side)}
        {...optional("before", frame.before)}
        {...optional("variant", frame.variant)}
        {...(frame.lightOnly ? { lightOnly: true } : {})}
        {...(selection === undefined ? {} : { selected: true })}
        {...(active === "dimmed" ? { dimmed: true } : {})}
        {...optional("late", lateState(frame))}
        {...optional("liveFailed", frame.liveFailed)}
        {...optional("overlay", frameOverlay(selection, overlay) ?? undefined)}
      >
        {frame.content === null ? null : (
          <FrameLabels
            entry={entry}
            frame={frame}
            frames={frames}
            selected={
              selection !== undefined && "instance" in selection
                ? selection.instance
                : undefined
            }
          >
            {frame.content}
          </FrameLabels>
        )}
      </canvasFrame.Component>
    </div>
  );
}
