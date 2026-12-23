/**
 * The rows of the whole Layers tree: a row for each frame that the canvas
 * shows, in the canvas's order, and under an open frame the rows of its
 * page, one level deeper. A row's id starts with its frame, because two
 * frames of a screen hold the same layers. A frame's row holds rows only
 * while its page gives some, so a frame that waits for its usage has no
 * disclosure.
 */

import type { LayersTreeLayer, LayersTreeRow } from "@mokly/ui/layers-tree";

import type { CanvasFramePlan } from "./canvas_frames.js";
import type { EditedLayers } from "./layers_edited.js";
import {
  frameOpenRows,
  isRowOpen,
  type LayersOpenFrames,
  type SelectionPath,
} from "./layers_open_rows.js";
import { layersRows, type LayersRow } from "./layers_rows.js";
import { frameName } from "./selection_details.js";
import type { FramesLayers } from "./use_frames_layers.js";

/** One row of the tree: a frame's own row, or a row of the frame's page. */
export interface FrameTreeRow extends LayersTreeRow {
  frame: CanvasFramePlan;
  /** The row of the frame's page, or none for the frame's own row. */
  row: LayersRow | undefined;
}

/** What a frame's row names: its label, after the glyph of its viewport. */
function frameLayer(frame: CanvasFramePlan): LayersTreeLayer {
  return {
    kind: "frame",
    glyph: frame.kind === "component" ? "frame" : frame.kind,
    name: frameName(frame),
  };
}

/** Whether a frame's row stands open while it holds rows. */
export function isFrameOpen(
  open: LayersOpenFrames,
  frame: string,
  current: string | undefined,
): boolean {
  return isRowOpen(open.frames, frame, frame === current);
}

export function framesRows({
  current,
  edited,
  frames,
  layers,
  open,
  selection,
}: {
  /** The key of the frame that holds the selection, else of the first one. */
  current: string | undefined;
  edited: EditedLayers;
  frames: readonly CanvasFramePlan[];
  layers: FramesLayers;
  open: LayersOpenFrames;
  selection: SelectionPath | undefined;
}): FrameTreeRow[] {
  return frames.flatMap((frame) => {
    const { key } = frame;
    const marks = frame.variantPath === edited.row;
    const holds = layers.holds(frame);
    const opened = holds && isFrameOpen(open, key, current);
    const own = selection?.frame === key ? selection : undefined;
    const head: FrameTreeRow = {
      id: key,
      depth: 0,
      disclosure: holds ? (opened ? "open" : "closed") : "none",
      edited: marks && edited.entry,
      frame,
      layer: frameLayer(frame),
      marked: own?.whole === true,
      row: undefined,
    };
    const tree = opened ? layers.model(frame).tree : undefined;
    if (!tree) return [head];
    const rows = layersRows(tree, frameOpenRows(open, key), own?.path.at(-1));
    return [
      head,
      ...rows.map((row) => ({
        ...row,
        id: `${key}/${row.id}`,
        depth: row.depth + 1,
        edited:
          marks &&
          row.layer.kind === "component" &&
          edited.instances.has(row.layer.key),
        frame,
        row,
      })),
    ];
  });
}
