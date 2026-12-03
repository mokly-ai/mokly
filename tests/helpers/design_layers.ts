import { withAncestors } from "./design_accessibility.js";
import { attribute, textContent, type HtmlElement } from "./html.js";
import type { ServedView } from "./served_design.js";

/** One drawn row of a Layers tree: its kind, its depth, and its name. */
export interface LayersRow {
  kind: string;
  depth: number;
  name: string;
}

/** The elements of a view that carry the class, in document order. */
function byClass(view: ServedView, name: string): HtmlElement[] {
  return [...withAncestors(view.document)]
    .map(([element]) => element)
    .filter((element) =>
      (attribute(element, "class") ?? "").split(/\s+/u).includes(name),
    );
}

/** The lines under the title of a view's Layers head, in order. */
export function layersHeadLines(view: ServedView): string[] {
  return byClass(view, "cv-layers-line").map((line) =>
    textContent(line).trim(),
  );
}

/**
 * The rows that a view's Layers tree draws, in order: each row's kind, its
 * depth, which its indent reads, and its name with its quiet detail.
 */
export function layersRows(view: ServedView): LayersRow[] {
  return byClass(view, "cv-layer").map((row) => ({
    kind: attribute(row, "data-cv-kind") ?? "",
    depth: Number(
      /--cv-depth:\s*(\d+)/u.exec(attribute(row, "style") ?? "")?.[1],
    ),
    name: textContent(row).trim(),
  }));
}
