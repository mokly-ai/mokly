/** Rows and a render helper that the Layers tree tests share. */

import { render } from "@testing-library/react";

import {
  LayersTree,
  type LayersTreeHead,
  type LayersTreeRow,
} from "../src/layers-tree/layers-tree.js";

/**
 * The rows of a small page: an open `main` with a closed Toolbar and an open
 * section, whose slot holds content and whose Action holds no rows, then a
 * footer.
 */
export const ROWS: readonly LayersTreeRow[] = [
  {
    id: "main",
    depth: 0,
    disclosure: "open",
    layer: { kind: "element", name: "main.welcome" },
  },
  {
    id: "toolbar",
    depth: 1,
    disclosure: "closed",
    layer: { kind: "component", title: "Toolbar", instanceId: "toolbar" },
  },
  {
    id: "section",
    depth: 1,
    disclosure: "open",
    layer: { kind: "element", name: "section.actions" },
  },
  {
    id: "slot",
    depth: 2,
    disclosure: "closed",
    layer: { kind: "slot", name: "children", writer: "Welcome" },
  },
  {
    id: "action",
    depth: 2,
    disclosure: "none",
    layer: { kind: "component", title: "Action", instanceId: "primary" },
  },
  {
    id: "footer",
    depth: 0,
    disclosure: "none",
    layer: { kind: "element", name: "footer" },
  },
];

/** A ready usage with element details, which needs no line. */
export const READY: LayersTreeHead = {};

/** Two frames: an open one whose page holds one row, and a closed one. */
export const FRAME_ROWS: readonly LayersTreeRow[] = [
  {
    id: "desktop-light",
    depth: 0,
    disclosure: "open",
    layer: { kind: "frame", glyph: "desktop", name: "Desktop · Light" },
  },
  {
    id: "desktop-light/main",
    depth: 1,
    disclosure: "none",
    layer: { kind: "element", name: "main.welcome" },
  },
  {
    id: "mobile-light",
    depth: 0,
    disclosure: "closed",
    layer: { kind: "frame", glyph: "mobile", name: "Mobile · Light" },
  },
];

/** The rows with the row of `id` marked as the selection's. */
export function markedAt(id: string | undefined): LayersTreeRow[] {
  return ROWS.map((row) => ({ ...row, marked: row.id === id }));
}

/** Each callback of the tree, as a list of calls. */
export function recordedActions(calls: unknown[][]) {
  return {
    onDisclosure: (id: string, open: boolean) =>
      calls.push(["disclosure", id, open]),
    onHover: (id: string | undefined) => calls.push(["hover", id]),
    onSelect: (id: string) => calls.push(["select", id]),
  };
}

/**
 * Render an interactive tree of `rows` that records its callbacks. `update`
 * renders the same tree with other rows.
 */
export function renderTree(
  rows: readonly LayersTreeRow[],
  calls: unknown[][] = [],
): {
  container: HTMLElement;
  update: (next: readonly LayersTreeRow[]) => void;
} {
  const tree = (next: readonly LayersTreeRow[]) => (
    <LayersTree
      count="1 frame"
      head={READY}
      rows={next}
      {...recordedActions(calls)}
    />
  );
  const { container, rerender } = render(tree(rows));
  return { container, update: (next) => rerender(tree(next)) };
}
