import type { ReactNode } from "react";

import { optional, useDesignInstance } from "../../library/composition.js";
import {
  layersTree,
  type LayersTreeFrame,
} from "../../library/inspector/layers-tree.js";
import type { ArtboardViewport } from "../../parts/artboards.js";

import type { CanvasDestination } from "./destinations.js";
import { screenFrames, type CanvasFrameSpec } from "./frames.js";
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

/** A frame as the Layers tree lists it. */
export type ListedFrame = Omit<LayersTreeFrame, "destination">;

/** The frames that the Layers tree lists, in the order of the canvas. */
export interface ListedFrames {
  frames: readonly ListedFrame[];
  /**
   * The frames of a screen's compact frame picker while nothing is selected,
   * of which the compact form lists the picked one.
   */
  picks?: readonly ListedFrame[] | undefined;
}

/**
 * The frames of a stage, each with the glyph of its kind. An edited frame
 * shows a page or a variant whose props the reader edited.
 */
export function listedFrames(
  frames: readonly CanvasFrameSpec[],
  edited: (frame: CanvasFrameSpec) => boolean = () => false,
): readonly ListedFrame[] {
  return frames.map((frame) => ({
    id: frame.id,
    kind:
      frame.kind === "desktop" || frame.kind === "mobile"
        ? frame.kind
        : "frame",
    label: frame.label,
    ...(edited(frame) ? { edited: true } : {}),
  }));
}

/**
 * The frames that Inspect lists for a screen while nothing is selected: each
 * frame that the canvas shows, and for the compact form each frame that the
 * frame picker offers. A desktop render lists the first shown frame first,
 * which the wide canvas opens, because below the shell's breakpoint it turns
 * compact too. A screen's frames share one tree.
 */
export function shownFrames(
  frames: readonly CanvasFrameSpec[],
  viewport: ArtboardViewport,
): ListedFrames {
  const [first] = frames;
  if (first === undefined) throw new Error("A stage shows a frame.");
  const picked = pickerFrames(frames);
  return {
    frames: listedFrames(frames),
    picks: listedFrames(
      viewport === "mobile"
        ? picked
        : [first, ...picked.filter((frame) => frame !== first)],
    ),
  };
}

/** A screen's four frames, with the picker's order for a phone. */
export const SCREEN_FRAMES: ListedFrames = shownFrames(
  screenFrames(() => null),
  "mobile",
);

/**
 * The Layers tree at the top of Inspect: a row for each frame that the
 * canvas shows, and under the current frame, which holds the selection, else
 * is the first one, the rows of its page. The rows follow the frame's
 * element layers, or, where the frame gives no element details, its
 * component rows alone. The wide panel draws the separator under the tree,
 * where the reader may have dragged it; the Inspect sheet of a phone has
 * none.
 */
export function InspectLayers({
  alone = false,
  current,
  frameLinks = {},
  frames: { frames, picks },
  nodes,
  selected = false,
  share,
  status = "elements",
  view = {},
}: {
  /** The compact canvas shows the current frame alone. */
  alone?: boolean | undefined;
  /** The id of the frame that holds the selection; the first one by default. */
  current?: string | undefined;
  /** The artboard that shows a frame selected, by the frame's id. */
  frameLinks?: Readonly<Record<string, CanvasDestination>> | undefined;
  frames: ListedFrames;
  nodes: readonly LayerNode[];
  /** The current frame itself is selected. */
  selected?: boolean | undefined;
  /** The share of Inspect's height where the reader dragged the separator. */
  share?: number | undefined;
  status?: LayersStatus | undefined;
  view?: LayersView | undefined;
}) {
  const sheet = usePanelSheet();
  const [first] = frames;
  if (first === undefined) throw new Error("The tree lists a frame.");
  const linked = (frame: ListedFrame): LayersTreeFrame => ({
    ...frame,
    ...optional("destination", frameLinks[frame.id]),
  });
  return (
    <layersTree.Component
      moklyInstance={useDesignInstance("layers")}
      alone={alone}
      current={current ?? first.id}
      frames={frames.map(linked)}
      selected={selected}
      tree={frameLayers(nodes, status, view)}
      separator={!sheet}
      {...optional("picks", picks?.map(linked))}
      {...optional("share", sheet ? undefined : share)}
    />
  );
}

/**
 * Inspect's body: the Layers tree at the top, in its own scroll region, and
 * under it the details, which hold Selection and scroll apart from the tree.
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
