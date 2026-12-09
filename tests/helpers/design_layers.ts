import { withAncestors } from "./design_accessibility.js";
import { attribute, textContent, type HtmlElement } from "./html.js";
import type { ServedCatalogue, ServedView } from "./served_design.js";

/** One drawn row of a Layers tree: its kind, its depth, and its name. */
export interface LayersRow {
  kind: string;
  depth: number;
  name: string;
}

/**
 * A copy of a screen's Inspect: the copy that the state shows, or, with a
 * selection, the copy with the selection cleared that a phone shows after a
 * pick of another frame.
 */
export type InspectCopy = "cleared" | "shown";

/** Whether an element with these ancestors lies in the copy. */
function inCopy(ancestors: readonly HtmlElement[], copy: InspectCopy): boolean {
  const cleared = ancestors.some(
    (node) => attribute(node, "data-cv-copy") === "cleared",
  );
  return cleared === (copy === "cleared");
}

/** The elements of a view's copy that carry the class, in document order. */
function byClass(
  view: ServedView,
  name: string,
  copy: InspectCopy,
): HtmlElement[] {
  return [...withAncestors(view.document)]
    .filter(
      ([element, ancestors]) =>
        (attribute(element, "class") ?? "").split(/\s+/u).includes(name) &&
        inCopy(ancestors, copy),
    )
    .map(([element]) => element);
}

/** An element's text, with its runs of white space joined. */
function text(element: HtmlElement): string {
  return textContent(element).replace(/\s+/gu, " ").trim();
}

/** The lines under the title of a view's Layers head, in order. */
export function layersHeadLines(
  view: ServedView,
  copy: InspectCopy = "shown",
): string[] {
  return byClass(view, "mbk-layers-line", copy).map((line) =>
    textContent(line).trim(),
  );
}

/** The Layers tree's root inset and its step for each level, in pixels. */
const ROOT_INSET = 8;
const INDENT_STEP = 12;

/** A drawn row: its kind, its depth, which its indent reads, and its name. */
function layersRow(row: HtmlElement): LayersRow {
  const indent = Number(
    /padding-left:\s*(\d+)px/u.exec(attribute(row, "style") ?? "")?.[1],
  );
  return {
    kind: attribute(row, "data-layer-kind") ?? "",
    depth: (indent - ROOT_INSET) / INDENT_STEP,
    name: textContent(row).trim(),
  };
}

/**
 * The rows that a view's Layers tree draws, in order: each row's kind, its
 * depth, which its indent reads, and its name with its quiet detail.
 */
export function layersRows(
  view: ServedView,
  copy: InspectCopy = "shown",
): LayersRow[] {
  return byClass(view, "mbk-layer", copy).map(layersRow);
}

/**
 * The selected row of a view's Layers tree and the rows that it holds, which
 * follow it at a greater depth; none while nothing is selected.
 */
export function selectedLayersRows(
  view: ServedView,
  copy: InspectCopy = "shown",
): LayersRow[] {
  const elements = byClass(view, "mbk-layer", copy);
  const at = elements.findIndex(
    (row) => attribute(row, "data-layer-marked") !== undefined,
  );
  if (at === -1) return [];
  const rows = elements.map(layersRow);
  const depth = rows[at]!.depth;
  const end = rows.findIndex((row, index) => index > at && row.depth <= depth);
  return rows.slice(at, end === -1 ? undefined : end);
}

/** A line of Inspect as a reader meets it: its text and its role, if any. */
interface InspectLine {
  text: string;
  role?: string;
}

function inspectLine(element: HtmlElement): InspectLine {
  const role = attribute(element, "role");
  return role === undefined
    ? { text: text(element) }
    : { text: text(element), role };
}

/** The lines under the title of a view's Layers head, with their roles. */
function layersHead(view: ServedView, copy: InspectCopy): InspectLine[] {
  return byClass(view, "mbk-layers-line", copy).map(inspectLine);
}

/**
 * The parts of a view's Selection section in its copy, in order: its head,
 * then each part below it, with their roles.
 */
function selectionParts(view: ServedView, copy: InspectCopy): InspectLine[] {
  const [section] = [...withAncestors(view.document)]
    .filter(
      ([element, ancestors]) =>
        element.tagName === "section" &&
        attribute(element, "aria-label") === "Selection" &&
        inCopy(ancestors, copy),
    )
    .map(([element]) => element);
  return (section?.childNodes ?? [])
    .filter((node): node is HtmlElement => "tagName" in node)
    .map(inspectLine);
}

/** The line of the design call of 2026-12-04 while element details load. */
const LOADING: InspectLine = { text: "Loading element details…" };

/** The Selection hint, which stays below the loading line. */
const HINT: InspectLine = {
  text: "Click an element on a frame to inspect it.",
};

/**
 * Welcome's Layers head while element details load: its count line, then the
 * loading line as a polite status.
 */
const LOADING_HEAD: InspectLine[] = [
  { text: "4 instances · 2 components" },
  { ...LOADING, role: "status" },
];

/**
 * Welcome's tree while element details load: its component rows alone, with
 * no element row and no slot row, closed, as the default depth keeps them.
 */
const LOADING_ROWS: LayersRow[] = [
  { kind: "component", depth: 0, name: "Action · details" },
  { kind: "component", depth: 0, name: "Toolbar · toolbar" },
];

/**
 * An Inspect copy that shows element details loading: its artboard, the
 * viewports that draw the copy, the row that its tree marks with the rows
 * that the marked row holds, and the parts of its Selection section directly
 * below the section's head.
 */
interface LoadingCopy {
  path: string;
  viewports: readonly ServedView["viewport"][];
  copy: InspectCopy;
  marked: readonly LayersRow[];
  selection: readonly InspectLine[];
}

/**
 * The Inspect copies that show element details loading. Each Selection
 * section shows the plain loading note directly below its head, above the
 * hint with nothing selected. A phone's cleared copy of a selection loads
 * too, because every frame first shows in Inspect at once.
 */
const LOADING_COPIES: readonly LoadingCopy[] = [
  {
    path: "design/canvas/layers/default/loading",
    viewports: ["desktop", "mobile"],
    copy: "shown",
    marked: [],
    selection: [LOADING, HINT],
  },
  {
    path: "design/canvas/layers/default/loading-selected",
    viewports: ["desktop", "mobile"],
    copy: "shown",
    marked: [{ kind: "component", depth: 0, name: "Action · details" }],
    selection: [LOADING],
  },
  {
    path: "design/canvas/layers/default/loading-selected",
    viewports: ["mobile"],
    copy: "cleared",
    marked: [],
    selection: [LOADING, HINT],
  },
];

/**
 * Each part of an Inspect copy that shows element details loading and draws
 * otherwise than the design calls of 2026-12-04 on item 127 say: the tree's
 * rows, its marked row, the Layers head, and the Selection section below its
 * head.
 */
export function loadingLayersViolations(catalogue: ServedCatalogue): string[] {
  const violations: string[] = [];
  for (const { copy, marked, path, selection, viewports } of LOADING_COPIES) {
    const views = catalogue.views.filter(
      (view) => view.path === path && viewports.includes(view.viewport),
    );
    if (views.length === 0) violations.push(`${path}: no view`);
    for (const view of views) {
      const parts = {
        rows: [layersRows(view, copy), LOADING_ROWS],
        marked: [selectedLayersRows(view, copy), marked],
        head: [layersHead(view, copy), LOADING_HEAD],
        selection: [
          selectionParts(view, copy).slice(1, 1 + selection.length),
          selection,
        ],
      };
      for (const [part, [actual, expected]] of Object.entries(parts))
        if (JSON.stringify(actual) !== JSON.stringify(expected))
          violations.push(
            `${view.route} ${copy} ${part}: ${JSON.stringify(actual)}`,
          );
    }
  }
  return violations;
}
