import type { ReactNode } from "react";

import { optional, useDesignInstance } from "../../library/composition.js";
import {
  layersTree,
  type LayersTreeProps,
} from "../../library/inspector/layers-tree.js";
import { useRenderedAppearance } from "../../parts/appearance.js";
import type { ArtboardViewport } from "../../parts/artboards.js";

import type { CanvasDestination } from "./destinations.js";
import type { CanvasFrameSpec } from "./frames.js";
import type { SelectionFrame } from "./instances.js";
import {
  layerCounts,
  layerRows,
  type LayerNode,
  type LayersView,
} from "./layers.js";
import { usePanelSheet } from "./panel.js";
import { openingFrame } from "./picked_frames.js";

/** How a frame's tree reads: its rows, or why it shows fewer. */
export type LayersStatus = LayersTreeProps["status"];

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
 * The frame whose page Inspect lists while nothing is selected: the first
 * shown frame on the wide canvas, and on a phone the one frame that the
 * compact form shows, in the scheme that the artboard renders in.
 */
export function useShownFrame(
  frames: readonly CanvasFrameSpec[],
  viewport: ArtboardViewport,
): SelectionFrame {
  const scheme = useRenderedAppearance();
  const id =
    viewport === "mobile" ? openingFrame(frames, scheme) : frames[0]?.id;
  const frame = frames.find((each) => each.id === id);
  if (frame === undefined) throw new Error("A stage shows a frame.");
  return { id: frame.id, label: frame.label };
}

/**
 * The Layers tree of one frame at the top of Inspect: the frame that holds
 * the selection, else the first shown frame. Its rows follow the frame's
 * element map, or, where the frame gives no element details, its component
 * rows alone. The wide panel draws the separator under the tree, where the
 * reader may have dragged it; the Inspect sheet of a phone has none.
 */
export function InspectLayers({
  frame,
  nodes,
  share,
  status = "elements",
  view = {},
}: {
  frame: SelectionFrame;
  nodes: readonly LayerNode[];
  /** The share of Inspect's height where the reader dragged the separator. */
  share?: number | undefined;
  status?: LayersStatus | undefined;
  view?: LayersView | undefined;
}) {
  const instance = useDesignInstance("layers");
  const sheet = usePanelSheet();
  const listed = status === "elements" || status === "components";
  return (
    <layersTree.Component
      moklyInstance={instance}
      frame={frame.label}
      status={status}
      {...(listed ? layerCounts(nodes) : {})}
      rows={
        listed
          ? layerRows(nodes, {
              ...view,
              componentsOnly: status === "components",
            })
          : []
      }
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
