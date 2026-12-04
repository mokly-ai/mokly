import type { ReactNode } from "react";

import { canvasFrame } from "../../library/canvas/canvas-frame.js";
import { optional, useDesignInstance } from "../../library/composition.js";

import type { CanvasEntry } from "./entries.js";
import { FrameLabels } from "./frame_labels.js";
import type { CanvasFrameSpec } from "./frames.js";
import type { CanvasInstance } from "./instances.js";
import { StageSelection } from "./selection.js";

/**
 * What lies over a frame: the drawn selection of an instance, under the
 * other marks that the stage gives the frame.
 */
function frameOverlay(
  selection: CanvasInstance | undefined,
  overlay: ReactNode,
): ReactNode {
  if (selection === undefined) return overlay;
  const drawn = <StageSelection instance={selection} />;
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
 * slot that draws no box of its own. The sketch's highlight labels open the
 * selections that the shown entry's records give in this frame's view. The
 * instance whose selection the frame draws has no label, because the
 * selection's name tag takes its place. The Frames filter hides the slot, so
 * a frame that the filter turns off stays hidden whatever rule shows the
 * frame, such as the compact frame picker's.
 */
export function StageFrame({
  entry,
  frame,
  frames,
  overlay,
  selected,
  selection,
  zoom,
}: {
  entry: CanvasEntry;
  frame: CanvasFrameSpec;
  /** The stage's frames, which the highlight labels' targets read. */
  frames: readonly CanvasFrameSpec[];
  overlay: ReactNode;
  selected: boolean;
  /** The instance whose selection the frame draws, if any. */
  selection: CanvasInstance | undefined;
  zoom: number;
}) {
  const viewport =
    frame.kind === "desktop" || frame.kind === "mobile"
      ? frame.kind
      : undefined;
  return (
    <div
      className="cv-frame-slot"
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
        {...(selected ? { selected } : {})}
        {...optional("overlay", frameOverlay(selection, overlay) ?? undefined)}
      >
        <FrameLabels
          entry={entry}
          frame={frame}
          frames={frames}
          selected={selection}
        >
          {frame.content}
        </FrameLabels>
      </canvasFrame.Component>
    </div>
  );
}
