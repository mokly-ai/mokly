import type { Viewport } from "@mokly/mokly";
import { CanvasFrame } from "@mokly/ui/canvas-frame";
import type { CanvasSectionFrame } from "@mokly/ui/canvas-section";
import { CanvasSelection } from "@mokly/ui/canvas-selection";
import type { SelectedInstance } from "@mokly/ui/inspect-selection";

import { frameSizes } from "./published-frames";
import type { ScreenFrame } from "./published-frames";
import { SampleScreen } from "./sample-screen";

/**
 * What the stage shows while an agent session is open on it: the session's
 * screens, as the session changed them, and the element that the member
 * picked for the next message, which the picked frame selects.
 */
export interface SessionStage {
  /** Whether the session changed the screen on stage. */
  edited: boolean;
  /** The element picked for the next message. */
  picked?: PickedElement;
  /** Whether the member picks an element, zoomed in on the frame. */
  picking?: boolean;
}

/** An element picked on the stage, as the viewer reads it from its frame. */
export interface PickedElement {
  component: string;
  props: readonly { name: string; value: string }[];
  source: string;
}

/**
 * Where the sample's hero action stands in the document of the frame that a
 * pick selects, in CSS pixels: the desktop frame of a desktop drawing and
 * the one frame of a phone drawing. The sample lays out at the frame's
 * nominal size, in the type of the drawing's viewport.
 */
const actionPlaces: Readonly<Record<Viewport, { x: number; y: number }>> = {
  desktop: { x: 32, y: 201 },
  mobile: { x: 20, y: 181 },
};

/** The size of the sample's hero action, as it is and as a session left it. */
function actionSize(edited: boolean) {
  return { width: edited ? 160 : 128, height: 32 };
}

/**
 * The picked element as Inspect's Selection shows it, since the pick
 * selects it: its component, the frame that holds it, its props, its size
 * and its source file.
 */
export function pickedSelection(
  session: SessionStage | undefined,
  frame: ScreenFrame,
): SelectedInstance | undefined {
  const picked = session?.picked;
  if (picked === undefined) return undefined;
  return {
    kind: "instance",
    component: { title: picked.component },
    frame: frame.label,
    props: picked.props,
    size: actionSize(session?.edited ?? false),
    source: picked.source,
  };
}

/**
 * One frame of the current screen on the canvas: the package's bare frame at
 * its viewport's nominal size, with its label and size tag, holding the
 * sample screen in the frame's own scheme, whatever the document's scheme
 * is, as a frame of the viewer shows its own view. A session's frame holds
 * the session's screen, and the frame of a pick selects the picked element.
 */
export function PublishedFrame({
  frame,
  session,
  pickedHere = false,
}: {
  frame: ScreenFrame;
  session?: SessionStage;
  /** Whether this frame holds the session's picked element. */
  pickedHere?: boolean;
}) {
  const { width, height } = frameSizes[frame.viewport];
  const edited = session?.edited ?? false;
  const picked = pickedHere ? session?.picked : undefined;
  const size = actionSize(edited);
  return (
    <CanvasFrame
      height={height}
      kind={frame.viewport}
      label={frame.label}
      scheme={frame.scheme}
      width={width}
      selected={picked !== undefined}
      marks={
        picked === undefined ? undefined : (
          <CanvasSelection
            box={{ ...actionPlaces[frame.viewport], ...size }}
            kind="instance"
            name={picked.component}
            size={size}
          />
        )
      }
    >
      <SampleScreen
        viewport={frame.viewport}
        scheme={frame.scheme}
        edited={edited}
      />
    </CanvasFrame>
  );
}

/**
 * The frames of the section, each in its cell at its nominal size. A
 * session's pick selects the first frame, which a desktop drawing lays out
 * as Desktop · Light and a phone drawing as its one frame.
 */
export function sectionFrames(
  frames: readonly ScreenFrame[],
  session?: SessionStage,
): CanvasSectionFrame[] {
  return frames.map((frame, index) => ({
    column: frame.column,
    row: frame.row,
    key: frame.key,
    ...frameSizes[frame.viewport],
    node: (
      <PublishedFrame
        frame={frame}
        {...(session === undefined ? {} : { session })}
        pickedHere={index === 0}
      />
    ),
  }));
}
