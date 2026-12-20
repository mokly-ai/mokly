/**
 * The Layers tree of the frame that Inspect lists, at the top of Inspect,
 * under the [Layers tree](../../../../docs/protocol/mokly-viewer-layers.md)
 * rules. The container draws the Layers model of `layers_model.ts`: the
 * head's lines and the rows under open rows. It keeps the open rows of the
 * frame: a selection opens its path and its own row, a new frame opens at the
 * default depth, and a selection that clears keeps each row as the reader
 * left it. A press on a component row or an element row selects its layer,
 * and a hover outlines it; a press on a slot row opens or closes it. The
 * separator shows the split that the shell keeps. `@mokly/ui/layers-tree`
 * draws the tree.
 */

import { useMemo, useState } from "react";

import { LayersTree, type LayersSeparator } from "@mokly/ui/layers-tree";

import type { CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasSelected } from "./canvas_selection.js";
import type { LayersModel } from "./layers_model.js";
import {
  DEFAULT_OPEN_ROWS,
  followSelection,
  setRowOpen,
  type LayersOpenRows,
} from "./layers_open_rows.js";
import {
  firstChildLayer,
  layersPath,
  layersRows,
  type LayersLayer,
  type LayersRow,
} from "./layers_rows.js";
import { frameName } from "./selection_details.js";
import { useShellKeyAction } from "./shell_key_bindings.js";

/** What the workspace gives Inspect for its Layers tree. */
export interface WorkspaceLayersInput {
  /**
   * The frame that the tree lists: the frame that holds the selection, else
   * the first frame that the canvas draws.
   */
  frame: CanvasFramePlan | undefined;
  /** The canvas selection, whose path the tree opens and whose row it marks. */
  selected: CanvasSelected | undefined;
  /** The title of each component, by its path. */
  titles: ReadonlyMap<string, string>;
  /** Select a row's component or element on the tree's frame. */
  select(layer: Exclude<LayersLayer, { kind: "slot" }>): void;
  /** Outline the layer of the row under the pointer, or none. */
  hover(layer: LayersLayer | undefined): void;
  /** The separator of Inspect's split, with the share that the shell keeps. */
  separator: LayersSeparator;
}

/** The open rows of the tree's frame, after the selection's path. */
function useOpenRows(
  frame: string | undefined,
  path: readonly string[],
): [LayersOpenRows, (next: LayersOpenRows) => void] {
  const [stored, setStored] = useState(DEFAULT_OPEN_ROWS);
  const followed =
    frame === undefined ? stored : followSelection(stored, frame, path);
  // A new frame or a new path changes the rows once, during this render.
  if (followed !== stored) setStored(followed);
  return [followed, setStored];
}

export function WorkspaceLayers({
  input,
  model,
  shown,
}: {
  input: WorkspaceLayersInput;
  /** The Layers model of the tree's frame. */
  model: LayersModel;
  shown?: boolean;
}) {
  const { frame, selected } = input;
  const tree = model.tree;
  const inFrame = frame && selected?.frame === frame.key ? selected : undefined;
  const path = layersPath(tree, inFrame);
  const [open, setOpen] = useOpenRows(frame?.key, path);
  const marked = path.at(-1);
  const rows = useMemo(
    () => (tree ? layersRows(tree, open, marked) : []),
    [marked, open, tree],
  );
  const byId = useMemo(
    () => new Map<string, LayersRow>(rows.map((row) => [row.id, row])),
    [rows],
  );
  const select = (layer: LayersLayer | undefined): boolean => {
    if (!layer || layer.kind === "slot") return false;
    input.select(layer);
    return true;
  };
  useShellKeyAction(
    "firstChild",
    () => shown === true && select(firstChildLayer(tree, inFrame)),
  );
  return (
    <LayersTree
      frame={frame ? frameName(frame) : ""}
      head={model.head}
      onDisclosure={(id, next) => setOpen(setRowOpen(open, id, next))}
      onHover={(id) =>
        input.hover(id === undefined ? undefined : byId.get(id)?.layer)
      }
      onSelect={(id) => select(byId.get(id)?.layer)}
      rows={rows}
      separator={input.separator}
    />
  );
}
