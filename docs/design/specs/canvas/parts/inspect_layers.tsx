import type { ReactNode } from "react";

import { optional, useDesignInstance } from "../../library/composition.js";
import { layersTree } from "../../library/inspector/layers-tree.js";
import type { ArtboardViewport } from "../../parts/artboards.js";

import type { CanvasDestination } from "./destinations.js";
import { screenFrames, type CanvasFrameSpec } from "./frames.js";
import type { SelectionFrame } from "./instances.js";
import {
  frameLayers,
  type LayerNode,
  type LayersStatus,
  type LayersView,
} from "./layers.js";
import { usePanelSheet } from "./panel.js";
import { pickerFrames } from "./picked_frames.js";

/** The node of a view's tree that opens the artboard, if any. */
export function layerAt(
  nodes: readonly LayerNode[],
  to: CanvasDestination | undefined,
): LayerNode | undefined {
  if (to === undefined) return undefined;
  for (const node of nodes) {
    if (node.to === to) return node;
    const below = layerAt(node.children, to);
    if (below !== undefined) return below;
  }
  return undefined;
}

/**
 * The frames whose page Inspect lists while nothing is selected: each frame
 * that the compact frame picker offers, of which the head names the picked
 * one. A desktop render lists the first shown frame first, which the wide
 * canvas names, because below the shell's breakpoint it turns compact too.
 * A screen's frames share one tree.
 */
export function shownFrames(
  frames: readonly CanvasFrameSpec[],
  viewport: ArtboardViewport,
): readonly SelectionFrame[] {
  const [first] = frames;
  if (first === undefined) throw new Error("A stage shows a frame.");
  const listed = pickerFrames(frames);
  const shown =
    viewport === "mobile"
      ? listed
      : [first, ...listed.filter((frame) => frame !== first)];
  return shown.map(({ id, label }) => ({ id, label }));
}

/**
 * The frames that a screen's compact frame picker offers, Mobile first, in
 * both schemes, for a panel that lists the page of the picked frame.
 */
export function screenPickerFrames(): readonly SelectionFrame[] {
  return shownFrames(
    screenFrames(() => null),
    "mobile",
  );
}

/**
 * The Layers tree at the top of Inspect: the tree of the frame that holds
 * the selection, else of the shown frames, whose head names the frame. Its
 * rows follow the frame's element layers, or, where the frame gives no element
 * details, its component rows alone. The wide panel draws the separator
 * under the tree, where the reader may have dragged it; the Inspect sheet of
 * a phone has none.
 */
export function InspectLayers({
  frames,
  nodes,
  share,
  status = "elements",
  view = {},
}: {
  /** The frame that the tree lists, or a phone's picker frames. */
  frames: readonly SelectionFrame[];
  nodes: readonly LayerNode[];
  /** The share of Inspect's height where the reader dragged the separator. */
  share?: number | undefined;
  status?: LayersStatus | undefined;
  view?: LayersView | undefined;
}) {
  const sheet = usePanelSheet();
  return (
    <layersTree.Component
      moklyInstance={useDesignInstance("layers")}
      frames={frames.map(({ id, label }) => ({ id, label }))}
      tree={frameLayers(nodes, status, view)}
      separator={!sheet}
      {...optional("share", sheet ? undefined : share)}
    />
  );
}

/**
 * Inspect's body: the Layers tree at the top, in its own scroll region, and
 * under it the details, Selection, Props, and Usage, which scroll apart from
 * the tree.
 */
export function InspectBody({
  children,
  layers,
}: {
  children: ReactNode;
  layers: ReactNode;
}) {
  return (
    <>
      {layers}
      <div className="cv-ins-details">{children}</div>
    </>
  );
}
