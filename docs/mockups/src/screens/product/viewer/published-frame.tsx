import { CanvasFrame } from "@mokly/ui/canvas-frame";
import type { CanvasSectionFrame } from "@mokly/ui/canvas-section";

import { frameSizes } from "./published-frames";
import type { ScreenFrame } from "./published-frames";
import { SampleScreen } from "./sample-screen";

/**
 * What the stage shows while an agent session is open on it: the session's
 * screens, as the session changed them.
 */
export interface SessionStage {
  /** Whether the session changed the screen on stage. */
  edited: boolean;
}

/**
 * One frame of the current screen on the canvas: the package's bare frame at
 * its viewport's nominal size, with its label and size tag, holding the
 * sample screen in the frame's own scheme, whatever the document's scheme
 * is, as a frame of the viewer shows its own view. A session's frame holds
 * the session's screen.
 */
export function PublishedFrame({
  frame,
  session,
}: {
  frame: ScreenFrame;
  session?: SessionStage;
}) {
  const { width, height } = frameSizes[frame.viewport];
  return (
    <CanvasFrame
      height={height}
      kind={frame.viewport}
      label={frame.label}
      scheme={frame.scheme}
      width={width}
    >
      <SampleScreen
        viewport={frame.viewport}
        scheme={frame.scheme}
        edited={session?.edited ?? false}
      />
    </CanvasFrame>
  );
}

/** The frames of the section, each in its cell at its nominal size. */
export function sectionFrames(
  frames: readonly ScreenFrame[],
  session?: SessionStage,
): CanvasSectionFrame[] {
  return frames.map((frame) => ({
    column: frame.column,
    row: frame.row,
    key: frame.key,
    ...frameSizes[frame.viewport],
    node: (
      <PublishedFrame
        frame={frame}
        {...(session === undefined ? {} : { session })}
      />
    ),
  }));
}
