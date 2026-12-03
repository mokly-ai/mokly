import { withAncestors } from "./design_accessibility.js";
import { attribute, textContent, type HtmlElement } from "./html.js";
import type { ServedView } from "./served_design.js";

/** One drawn row of a Layers tree: its kind, its depth, and its name. */
export interface LayersRow {
  kind: string;
  depth: number;
  name: string;
}

/**
 * The elements of a view that carry the class, in document order. A screen's
 * Inspect with a selection also holds a copy of itself with the selection
 * cleared, for a pick of another frame, which these readers leave out.
 */
function byClass(view: ServedView, name: string): HtmlElement[] {
  return [...withAncestors(view.document)]
    .filter(
      ([element, ancestors]) =>
        (attribute(element, "class") ?? "").split(/\s+/u).includes(name) &&
        !ancestors.some(
          (node) => attribute(node, "data-cv-copy") === "cleared",
        ),
    )
    .map(([element]) => element);
}

/** The lines under the title of a view's Layers head, in order. */
export function layersHeadLines(view: ServedView): string[] {
  return byClass(view, "cv-layers-line").map((line) =>
    textContent(line).trim(),
  );
}

/** A drawn row: its kind, its depth, which its indent reads, and its name. */
function layersRow(row: HtmlElement): LayersRow {
  return {
    kind: attribute(row, "data-cv-kind") ?? "",
    depth: Number(
      /--cv-depth:\s*(\d+)/u.exec(attribute(row, "style") ?? "")?.[1],
    ),
    name: textContent(row).trim(),
  };
}

/**
 * The rows that a view's Layers tree draws, in order: each row's kind, its
 * depth, which its indent reads, and its name with its quiet detail.
 */
export function layersRows(view: ServedView): LayersRow[] {
  return byClass(view, "cv-layer").map(layersRow);
}

/**
 * The selected row of a view's Layers tree and the rows that it holds, which
 * follow it at a greater depth; none while nothing is selected.
 */
export function selectedLayersRows(view: ServedView): LayersRow[] {
  const elements = byClass(view, "cv-layer");
  const at = elements.findIndex(
    (row) => attribute(row, "data-cv-state") === "selected",
  );
  if (at === -1) return [];
  const rows = elements.map(layersRow);
  const depth = rows[at]!.depth;
  const end = rows.findIndex((row, index) => index > at && row.depth <= depth);
  return rows.slice(at, end === -1 ? undefined : end);
}
