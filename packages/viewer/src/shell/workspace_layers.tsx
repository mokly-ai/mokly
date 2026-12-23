/**
 * The Layers tree at the top of Inspect, under the
 * [Layers tree](../../../../docs/protocol/mokly-viewer-layers.md) rules: a
 * row for each frame that the canvas shows, and under an open frame the
 * layers of its page. The container draws the rows of
 * `layers_frame_rows.ts`, and the head's line of the current frame: the
 * frame that holds the selection, else the first frame. It keeps the open
 * rows: a selection opens its frame, its path and its own row, a new frame
 * opens at the default depth, and a selection that clears keeps each row as
 * the reader left it. A press on a frame row, a component row or an element
 * row selects what it names, and closes no frame that stands open, so no row
 * moves under the pointer. A hover outlines a component or an element, and a
 * press on a slot row opens or closes it. The separator shows the split that
 * the shell keeps. `@mokly/ui/layers-tree` draws the tree.
 */

import { useMemo, useState } from "react";

import { LayersTree, type LayersSeparator } from "@mokly/ui/layers-tree";

import type { CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasSelected } from "./canvas_selection.js";
import type { EditedLayers } from "./layers_edited.js";
import {
  framesRows,
  isFrameOpen,
  type FrameTreeRow,
} from "./layers_frame_rows.js";
import {
  DEFAULT_OPEN_FRAMES,
  followFrameSelection,
  setFrameRowOpen,
  setFramesOpen,
  type SelectionPath,
} from "./layers_open_rows.js";
import { layersPath, type LayersLayer } from "./layers_rows.js";
import type { FramesLayers } from "./use_frames_layers.js";

/** What the workspace gives Inspect for its Layers tree. */
export interface WorkspaceLayersInput {
  /** The frames and the components whose props the reader edited. */
  edited: EditedLayers;
  /**
   * The current frame: the frame that holds the selection, else the first
   * frame that the canvas draws.
   */
  frame: CanvasFramePlan | undefined;
  /** The frames that the canvas shows, which the tree lists, in its order. */
  frames: readonly CanvasFramePlan[];
  /** The canvas selection, whose path the tree opens and whose row it marks. */
  selected: CanvasSelected | undefined;
  /** The title of each component, by its path. */
  titles: ReadonlyMap<string, string>;
  /** Select a frame, or the component or the element of a row on it. */
  select(
    frame: CanvasFramePlan,
    layer: Exclude<LayersLayer, { kind: "slot" }> | undefined,
  ): void;
  /** Outline the layer of the row under the pointer, or none. */
  hover(frame: CanvasFramePlan, layer: LayersLayer | undefined): void;
  /** The separator of Inspect's split, with the share that the shell keeps. */
  separator: LayersSeparator;
}

/** The selection's frame, and its path in that frame's tree. */
function selectionPath(
  { frame, selected }: WorkspaceLayersInput,
  layers: FramesLayers,
): SelectionPath | undefined {
  if (!frame || selected?.frame !== frame.key) return undefined;
  return {
    frame: frame.key,
    path: layersPath(layers.model(frame).tree, selected),
    whole: selected.kind === "frame",
  };
}

export function WorkspaceLayers({
  input,
  layers,
}: {
  input: WorkspaceLayersInput;
  /** The Layers models of the listed frames. */
  layers: FramesLayers;
}) {
  const { edited, frame, frames } = input;
  const current = frame?.key;
  const selection = selectionPath(input, layers);
  const [stored, setOpen] = useState(DEFAULT_OPEN_FRAMES);
  const open = followFrameSelection(stored, selection);
  // A new selection or a new path changes the rows once, during this render.
  if (open !== stored) setOpen(open);
  const marked = selection?.path.at(-1);
  const whole = selection?.whole;
  const rows = useMemo(
    () => framesRows({ current, edited, frames, layers, open, selection }),
    [current, edited, frames, layers, marked, open, whole],
  );
  const byId = useMemo(
    () => new Map<string, FrameTreeRow>(rows.map((row) => [row.id, row])),
    [rows],
  );
  return (
    <LayersTree
      count={
        frames.length === 1
          ? "1 frame"
          : frames.length > 1
            ? `${frames.length} frames`
            : undefined
      }
      head={layers.model(frame).head}
      onDisclosure={(id, next) => {
        const at = byId.get(id);
        if (!at) return;
        const { key } = at.frame;
        setOpen(
          at.row
            ? setFrameRowOpen(open, key, at.row.id, next)
            : setFramesOpen(open, [key], next),
        );
      }}
      onHover={(id) => {
        const at = id === undefined ? undefined : byId.get(id);
        const shown = at?.frame ?? frame;
        if (shown) input.hover(shown, at?.row?.layer);
      }}
      onSelect={(id) => {
        const at = byId.get(id);
        const layer = at?.row?.layer;
        if (!at || layer?.kind === "slot") return;
        // The frames that stand open keep their rows, so the tree holds still.
        const shown = frames
          .map(({ key }) => key)
          .filter((key) => isFrameOpen(open, key, current));
        setOpen(setFramesOpen(open, shown, true));
        input.select(at.frame, layer);
      }}
      rows={rows}
      separator={input.separator}
    />
  );
}
