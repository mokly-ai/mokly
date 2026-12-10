import { withAncestors } from "./design_accessibility.js";
import { attribute, textContent, type HtmlElement } from "./html.js";
import type { ServedCatalogue, ServedView } from "./served_design.js";

/**
 * The artboards of Welcome's highlight at the nested depth of its Toolbar,
 * with the Toolbar's first Action selected on Mobile · Light: with the
 * phone's Inspect sheet open, and with it closed, so that a phone shows the
 * label that moves below its box. Both draw the same labels in each frame.
 */
const NESTED_STATES = [
  { path: "design/canvas/layers/default/highlight-nested", closed: false },
  {
    path: "design/canvas/layers/default/highlight-nested-closed",
    closed: true,
  },
];

/**
 * The Toolbar's two Actions, in the order in which the Toolbar renders them:
 * a phone stacks the first above the second, and a desktop stands it to the
 * left, so the highlighted boxes in page order name them.
 */
const ACTIONS = ["Action · primary", "Action · secondary"];

/**
 * A label's place, under the design calls of 2026-12-04 on item 123: 22px
 * above its box, or 3px below it, at the box's left edge in both places.
 */
type Place = "above" | "below";
const ABOVE = 22;
const BELOW = 3;

/**
 * The labels that each stage frame draws, and where. Mobile · Light draws the
 * selection, whose name tag takes the place of the first Action's label. On
 * both phone frames, the first Action's box would hide the second Action's
 * label, so that label stands below its box. Every other label stands above
 * its box.
 */
const PLACES: Readonly<Record<string, Readonly<Record<string, Place>>>> = {
  "desktop-light": {
    "Action · primary": "above",
    "Action · secondary": "above",
  },
  "mobile-light": { "Action · secondary": "below" },
  "desktop-dark": {
    "Action · primary": "above",
    "Action · secondary": "above",
  },
  "mobile-dark": { "Action · primary": "above", "Action · secondary": "below" },
};

/** A highlighted box, as the mask's outline draws it. */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A drawn label: its text, and its place from the document's corner. */
interface Label {
  text: string;
  left: number;
  top: number;
}

function hasClass(element: HtmlElement, name: string): boolean {
  return (attribute(element, "class") ?? "").split(/\s+/u).includes(name);
}

/** The elements inside a node that carry the class, in document order. */
function inside(node: HtmlElement, name: string): HtmlElement[] {
  return [...withAncestors(node)]
    .map(([element]) => element)
    .filter((element) => element !== node && hasClass(element, name));
}

function box(outline: HtmlElement): Box {
  const length = (name: string) => Number(attribute(outline, name));
  return {
    x: length("x"),
    y: length("y"),
    width: length("width"),
    height: length("height"),
  };
}

function label(element: HtmlElement): Label {
  const style = attribute(element, "style") ?? "";
  const length = (name: string) =>
    Number(new RegExp(`${name}:\\s*(-?[\\d.]+)px`, "u").exec(style)?.[1]);
  return {
    text: textContent(element).trim(),
    left: length("left"),
    top: length("top"),
  };
}

/** Whether two lengths in pixels agree within rounding. */
function near(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.01;
}

/** The elements of a view that the predicate keeps, in document order. */
function elements(
  view: ServedView,
  keep: (element: HtmlElement) => boolean,
): HtmlElement[] {
  return [...withAncestors(view.document)]
    .map(([element]) => element)
    .filter(keep);
}

/**
 * Each stage frame of a nested view that draws a label otherwise than the
 * design calls say: a label that the frame should not draw, a missing label,
 * or a label away from its place above or below its box.
 */
function frameViolations(view: ServedView): string[] {
  const violations: string[] = [];
  const frames = elements(
    view,
    (element) =>
      hasClass(element, "cv-frame") &&
      attribute(element, "data-cv-frame") !== undefined,
  );
  const ids = frames.map((frame) => attribute(frame, "data-cv-frame"));
  if (ids.join() !== Object.keys(PLACES).join())
    violations.push(`${view.route}: frames ${ids.join(", ")}`);
  for (const frame of frames) {
    const id = attribute(frame, "data-cv-frame") ?? "";
    const where = `${view.route} ${id}`;
    const places = PLACES[id] ?? {};
    const boxes = inside(frame, "mbk-highlight-outline")
      .map(box)
      .sort((a, b) => a.y - b.y || a.x - b.x);
    const labels = inside(frame, "mbk-highlight-label").map(label);
    if (boxes.length !== ACTIONS.length)
      violations.push(`${where}: ${boxes.length} highlighted boxes`);
    const drawn = labels.map(({ text }) => text).sort();
    if (drawn.join() !== Object.keys(places).sort().join())
      violations.push(`${where}: labels ${drawn.join(", ")}`);
    for (const { left, text, top } of labels) {
      const place = places[text];
      const of = boxes[ACTIONS.indexOf(text)];
      if (place === undefined || of === undefined) continue;
      const expected =
        place === "above" ? of.y - ABOVE : of.y + of.height + BELOW;
      if (!near(left, of.x) || !near(top, expected))
        violations.push(
          `${where}: ${text} at ${left}, ${top}, not ${place} its box at ${of.x}, ${of.y}`,
        );
    }
  }
  return violations;
}

/**
 * Each view of the nested states that draws otherwise than the design calls
 * say: a stage whose highlight is not on, a phone document of the closed
 * state that draws the Inspect sheet, or a frame's labels.
 */
export function nestedLabelViolations(catalogue: ServedCatalogue): string[] {
  const violations: string[] = [];
  for (const { closed, path } of NESTED_STATES) {
    const views = catalogue.views.filter((view) => view.path === path);
    if (views.length === 0) violations.push(`${path}: no view`);
    for (const view of views) {
      const stages = elements(view, (element) => hasClass(element, "cv-view"));
      const on = stages.map((stage) => attribute(stage, "data-cv-highlight"));
      if (on.join() !== "on")
        violations.push(
          `${view.route}: highlight ${on.map((value) => value ?? "off").join(", ")}`,
        );
      const sheets = elements(
        view,
        (element) =>
          hasClass(element, "cv-float") &&
          attribute(element, "data-sheet") !== undefined,
      );
      if (closed && view.viewport === "mobile" && sheets.length > 0)
        violations.push(`${view.route}: draws the Inspect sheet`);
      violations.push(...frameViolations(view));
    }
  }
  return violations;
}
