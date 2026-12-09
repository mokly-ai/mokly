import type { ReactNode } from "react";

import { FrameLabelsScope } from "../../parts/depicted_view.js";

import { CANVAS_ENTRIES, type CanvasEntry } from "./entries.js";
import type { CanvasFrameSpec } from "./frames.js";
import {
  DETAILS_INSTANCES,
  TOOLBAR_INSTANCES,
  WELCOME_INSTANCES,
} from "./instance_records.js";
import { instanceLabel, type CanvasInstance } from "./instances.js";

/** The instance records of each entry that has them, by the entry's path. */
const ENTRY_RECORDS = new Map<string, Readonly<Record<string, CanvasInstance>>>(
  [
    [CANVAS_ENTRIES.welcome.path, WELCOME_INSTANCES],
    [CANVAS_ENTRIES.details.path, DETAILS_INSTANCES],
    [CANVAS_ENTRIES.toolbar.path, TOOLBAR_INSTANCES],
  ],
);

/**
 * The artboards that the highlight labels of one frame of the shown entry
 * open: each instance whose record selects it in the frame's view, by its
 * label. Every frame of a screen shows the screen's one view, as each
 * viewport and scheme renders it, while each row of a variant set shows
 * another example. A label of another row names another instance, also
 * where its text is the same, such as on the Toolbar's Default row, so it
 * stays a picture.
 */
function labelTargets(
  entry: CanvasEntry,
  frame: CanvasFrameSpec,
  frames: readonly CanvasFrameSpec[],
) {
  const rowOf = (id: string) =>
    frames.find((candidate) => candidate.id === id)?.variant;
  const records = Object.values(ENTRY_RECORDS.get(entry.path) ?? {});
  return new Map(
    records
      .filter((record) => rowOf(record.frame.id) === frame.variant)
      .map((record) => [instanceLabel(record), record.page]),
  );
}

/**
 * A stage frame's content with the artboards that its highlight labels
 * open, from the instance records of the shown entry, and the instance whose
 * selection the frame draws, whose label the selection's name tag replaces.
 * An entry without records, such as a use case, keeps its labels as
 * pictures.
 */
export function FrameLabels({
  children,
  entry,
  frame,
  frames,
  selected,
}: {
  children: ReactNode;
  entry: CanvasEntry;
  /** The frame that holds the content. */
  frame: CanvasFrameSpec;
  /** The stage's frames, whose rows tell the examples apart. */
  frames: readonly CanvasFrameSpec[];
  /** The instance whose selection this frame draws, if any. */
  selected?: CanvasInstance | undefined;
}) {
  return (
    <FrameLabelsScope
      selected={selected === undefined ? undefined : instanceLabel(selected)}
      targets={labelTargets(entry, frame, frames)}
    >
      {children}
    </FrameLabelsScope>
  );
}
