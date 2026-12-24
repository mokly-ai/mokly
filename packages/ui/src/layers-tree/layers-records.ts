/** The plain records from which the host builds the Layers tree. */

import type { ReactNode } from "react";

import type { ElementDetailsStatus } from "../element-details/element-details.js";

/** The glyph of a frame row: its viewport, or a frame of a variant set. */
export type LayersFrameGlyph = "desktop" | "frame" | "mobile";

/** What one row names: a frame, a component instance, an element, or a slot. */
export type LayersTreeLayer =
  /** A frame of the canvas, by its label, such as `Mobile · Light`. */
  | { kind: "frame"; name: ReactNode; glyph: LayersFrameGlyph }
  /** An instance, by its component's title and its instance id. */
  | { kind: "component"; title: string; instanceId: string }
  /** An element, by its tag and its first class, such as `div.toolbar`. */
  | { kind: "element"; name: string }
  /** A slot, by its name and the writer of its content. */
  | { kind: "slot"; name: string; writer: string };

/** Whether a row stands open, closed, or holds no rows. */
export type LayersDisclosure = "open" | "closed" | "none";

/**
 * One shown row of the tree: a frame row for each frame that the canvas
 * shows, and under an open one its layers in page order. The host lists only
 * the rows under open rows, each with its depth below the frame rows.
 */
export interface LayersTreeRow {
  /** The row's stable id, which each callback receives. */
  id: string;
  /** The row's level: 0 for a frame row. */
  depth: number;
  disclosure: LayersDisclosure;
  layer: LayersTreeLayer;
  /** Whether the row is the selection's row. */
  marked?: boolean | undefined;
  /**
   * Whether the reader edited the props of what the row names: a component
   * instance, or the page or the variant that a frame shows.
   */
  edited?: boolean | undefined;
  /** Whether a static depiction draws the row under the pointer. */
  hovered?: boolean | undefined;
  /**
   * The address that the row of a static depiction opens, such as the
   * document that shows its layer selected. The row is then a link.
   */
  href?: string | undefined;
  /** Whether the static row's link opens the current page. */
  current?: boolean | undefined;
}

/** Why the current frame lists no layers: its usage waits or is missing. */
export type LayersUsageStatus = "unavailable" | "waiting";

/**
 * The head's lines below its title, which speak of the current frame: the
 * frame that holds the selection, else the first frame.
 */
export interface LayersTreeHead {
  /**
   * Why the frame lists no layers, while it lists none: its usage is
   * pending, or it is unavailable, as for a frame that holds no page.
   */
  usage?: LayersUsageStatus | undefined;
  /**
   * Why the frame's element details are not ready, while they are not and
   * the usage is ready: they load, or the frame has none.
   */
  elementDetails?: ElementDetailsStatus | undefined;
}

/**
 * The separator under the tree, which splits Inspect's height between the
 * tree and the details. Each share is a fraction of the split's height, or
 * in a panel that fits its content, of the height that the split can take. A
 * separator without `onShare` is a picture of its grip.
 */
export interface LayersSeparator {
  /**
   * The share of the split's height that the tree takes, from 0 to 1.
   * Without it the tree takes the height of its open rows, up to the
   * starting share of one half.
   */
  share?: number | undefined;
  /**
   * Receives each share that a drag, a key, or a double click asks for,
   * inside the separator's bounds.
   */
  onShare?: ((share: number) => void) | undefined;
  /** Receives the share to keep once a drag, a key, or a double click ends. */
  onShareCommit?: ((share: number) => void) | undefined;
  /**
   * Receives a double click, which restores the start: the host forgets the
   * chosen share. Without it, a double click chooses a share of one half
   * through `onShare` and `onShareCommit`, which can be taller than the start.
   */
  onShareReset?: (() => void) | undefined;
  /** Receives `true` when a drag starts and `false` when it ends. */
  onResizing?: ((resizing: boolean) => void) | undefined;
}

/** The greatest share of the split's height that the tree starts with. */
export const STARTING_SHARE = 0.5;
