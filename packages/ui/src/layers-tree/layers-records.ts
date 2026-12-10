/** The plain records from which the host builds the Layers tree. */

import type { ElementDetailsStatus } from "../element-details/element-details.js";

/** What one row names: a component instance, an element, or a slot. */
export type LayersTreeLayer =
  /** An instance, by its component's title and its instance id. */
  | { kind: "component"; title: string; instanceId: string }
  /** An element, by its tag and its first class, such as `div.toolbar`. */
  | { kind: "element"; name: string }
  /** A slot, by its name and the writer of its content. */
  | { kind: "slot"; name: string; writer: string };

/** Whether a row stands open, closed, or holds no rows. */
export type LayersDisclosure = "open" | "closed" | "none";

/**
 * One shown row of the tree, in page order. The host lists only the rows
 * under open rows, each with its depth below the top rows.
 */
export interface LayersTreeRow {
  /** The row's stable id, which each callback receives. */
  id: string;
  /** The row's level: 0 for a top row. */
  depth: number;
  disclosure: LayersDisclosure;
  layer: LayersTreeLayer;
  /** Whether the row is the selection's row. */
  marked?: boolean | undefined;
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

/** The head's usage line, or why the tree lists no rows. */
export type LayersUsageLine =
  /** The frame's usage is pending. */
  | { kind: "waiting" }
  /** The frame's usage is unavailable, or the frame holds no page. */
  | { kind: "unavailable" }
  /** The usage is ready and the view uses no registered component. */
  | { kind: "empty" }
  /** The usage is ready: its instance records and their components. */
  | { kind: "count"; instances: number; components: number };

/** The states of the head's lines below its title. */
export interface LayersTreeHead {
  usage: LayersUsageLine;
  /**
   * Why the frame's element details are not ready, while they are not and
   * the usage is ready: they load, or the frame has none.
   */
  elementDetails?: ElementDetailsStatus | undefined;
}

/**
 * The separator under the tree, which splits Inspect's height between the
 * tree and the details. Each share is a fraction of the split's height. A
 * separator without `onShare` is a picture of its grip.
 */
export interface LayersSeparator {
  /**
   * The share of the split's height that the tree may take, from 0 to 1.
   * Without it the tree takes up to the starting share of two fifths.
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
   * Receives a double click, which restores the starting share. With it the
   * host forgets the chosen share instead of receiving the starting share
   * through `onShare` and `onShareCommit`.
   */
  onShareReset?: (() => void) | undefined;
  /** Receives `true` when a drag starts and `false` when it ends. */
  onResizing?: ((resizing: boolean) => void) | undefined;
}

/** The share of the split's height that the tree starts with. */
export const STARTING_SHARE = 0.4;

/** Whether the head's usage line lets the tree list rows. */
export function usageListsRows(usage: LayersUsageLine): boolean {
  return usage.kind === "empty" || usage.kind === "count";
}
