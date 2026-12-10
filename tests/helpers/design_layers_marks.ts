import { withAncestors } from "./design_accessibility.js";
import { attribute, textContent, type HtmlElement } from "./html.js";
import type { ServedCatalogue, ServedView } from "./served_design.js";

/**
 * The kinds of the Selection section of an Inspect copy: the hint while
 * nothing is selected, a selected instance, a selected element, and a
 * selected frame of a variant set, a component's frame for one saved variant.
 */
const SELECTION_KINDS = [
  "hint",
  "selected instance",
  "selected element",
  "selected frame",
] as const;

type SelectionKind = (typeof SELECTION_KINDS)[number];

/**
 * The rows that the copy's Layers tree marks beside each kind. A selected
 * instance or element marks its own row, as the Open Rows section of
 * `docs/protocol/mokly-viewer-layers.md` says. Neither the hint nor a
 * selected frame has a row.
 */
const MARKED_ROWS: Readonly<Record<SelectionKind, number>> = {
  hint: 0,
  "selected instance": 1,
  "selected element": 1,
  "selected frame": 0,
};

/** One Inspect copy: its label, its Layers tree, and the details below it. */
interface InspectCopyParts {
  label: string;
  layers: HtmlElement;
  details: HtmlElement;
}

/** Whether an element's class list names a class. */
function hasClass(element: HtmlElement, name: string): boolean {
  return (attribute(element, "class") ?? "").split(/\s+/u).includes(name);
}

/** An element's text, with its runs of white space joined. */
function text(element: HtmlElement): string {
  return textContent(element).replace(/\s+/gu, " ").trim();
}

/** The elements of a subtree, its root first, in document order. */
function subtree(root: HtmlElement): HtmlElement[] {
  return [...withAncestors(root)].map(([element]) => element);
}

/**
 * The kinds whose marks a Selection section draws: one, unless it breaks.
 * The markup names no kind, so each kind has marks that the other kinds do
 * not draw. The hint draws its paragraph, apart from the note on element
 * details. A selected element draws its Tag row, and a selected frame draws
 * the Frame chip in its head and its Variant and Scheme rows. A selected
 * instance draws its component's chip in its head and its source line. An
 * element that a component owns draws that chip and line too, so an
 * instance also draws no Tag row.
 */
function selectionKinds(section: HtmlElement): SelectionKind[] {
  const parts = [...withAncestors(section)];
  const elements = parts.map(([element]) => element);
  const chips = parts
    .filter(
      ([element, ancestors]) =>
        hasClass(element, "cv-ins-chip") &&
        ancestors.some((ancestor) => hasClass(ancestor, "cv-sec-head")),
    )
    .map(([element]) => element);
  const frameChip = chips.some((chip) => text(chip) === "Frame");
  const componentChip = chips.some(
    (chip) =>
      text(chip) !== "Frame" && attribute(chip, "data-cv-kind") !== "screen",
  );
  const labels = new Set(
    elements.filter((element) => element.tagName === "dt").map(text),
  );
  const source = elements.some((element) => hasClass(element, "cv-source"));
  const marks: Readonly<Record<SelectionKind, boolean>> = {
    hint: elements.some(
      (element) =>
        hasClass(element, "cv-hint") && !hasClass(element, "cv-el-note"),
    ),
    "selected instance": componentChip && source && !labels.has("Tag"),
    "selected element": labels.has("Tag"),
    "selected frame":
      frameChip && labels.has("Variant") && labels.has("Scheme"),
  };
  return SELECTION_KINDS.filter((kind) => marks[kind]);
}

/** The number of rows that a Layers tree marks as selected. */
function markedRows(layers: HtmlElement): number {
  return subtree(layers).filter(
    (element) =>
      hasClass(element, "mbk-layer") &&
      attribute(element, "data-layer-marked") !== undefined,
  ).length;
}

/** Whether an element is the section of a Layers tree. */
function isLayersSection(element: HtmlElement): boolean {
  return (
    element.tagName === "section" &&
    attribute(element, "aria-label") === "Layers" &&
    hasClass(element, "mbk-layers")
  );
}

/**
 * Whether an element is the tree's part of the mockups' split of Inspect,
 * which holds the section of a Layers tree.
 */
function isLayersTree(element: HtmlElement): boolean {
  return (
    hasClass(element, "cv-layers") && subtree(element).some(isLayersSection)
  );
}

/**
 * The name of the copy around an element: the `data-cv-copy` of its
 * wrapper, or `shown` where it has none.
 */
function copyName(ancestors: readonly HtmlElement[]): string {
  for (const ancestor of ancestors) {
    const name = attribute(ancestor, "data-cv-copy");
    if (name !== undefined) return name;
  }
  return "shown";
}

/**
 * The Inspect copies of a view, in document order: each Layers tree whose
 * next sibling element is Inspect's details, as `InspectBody` draws them.
 * A Layers tree without these details, such as a sample of the Layers tree
 * in the design library, is no copy.
 * A copy's label is the view's route and the copy's name, with the copy's
 * number where the document holds more than one copy of that name.
 */
function inspectCopies(view: ServedView): InspectCopyParts[] {
  const copies: { name: string; layers: HtmlElement; details: HtmlElement }[] =
    [];
  for (const [element, ancestors] of withAncestors(view.document)) {
    const [parent] = ancestors;
    if (parent === undefined || !isLayersTree(element)) continue;
    const siblings = parent.childNodes.filter(
      (node): node is HtmlElement => "tagName" in node,
    );
    const details = siblings[siblings.indexOf(element) + 1];
    if (details === undefined || !hasClass(details, "cv-ins-details")) continue;
    copies.push({ name: copyName(ancestors), layers: element, details });
  }
  const names = copies.map(({ name }) => name);
  return copies.map(({ details, layers, name }, index) => {
    const same = (other: string) => other === name;
    const number = names.slice(0, index + 1).filter(same).length;
    const repeated = names.filter(same).length > 1;
    const label = `${view.route} ${name}${repeated ? ` ${number}` : ""}`;
    return { label, layers, details };
  });
}

/**
 * Each Inspect copy of the design documents whose Layers tree breaks the
 * mark rule, by its route and its copy's name: the tree marks exactly one row
 * beside a selected instance or element, and none beside the hint or a
 * selected frame. A copy whose details hold no Selection section is outside
 * the rule, so the check skips it. A copy with more than one Selection
 * section, or with a section of no kind or of more than one, breaks the rule.
 * So do the design documents as a whole when none of their copies shows one
 * of the kinds, so that a change of the markup cannot pass on no copy.
 */
export function layersMarkViolations(catalogue: ServedCatalogue): string[] {
  const violations: string[] = [];
  const shown = new Set<SelectionKind>();
  const copies = catalogue.views
    .filter((view) => view.path.startsWith("design/"))
    .flatMap((view) => inspectCopies(view));
  for (const { details, label, layers } of copies) {
    const [selection, ...others] = subtree(details).filter(
      (element) =>
        element.tagName === "section" &&
        attribute(element, "aria-label") === "Selection",
    );
    if (selection === undefined) continue;
    if (others.length > 0) {
      violations.push(`${label}: ${others.length + 1} Selection sections`);
      continue;
    }
    const kinds = selectionKinds(selection);
    const [kind] = kinds;
    if (kind === undefined || kinds.length > 1) {
      const matched = kinds.length === 0 ? "no kind" : kinds.join(" and ");
      violations.push(`${label}: the Selection section matches ${matched}`);
      continue;
    }
    shown.add(kind);
    const marked = markedRows(layers);
    if (marked !== MARKED_ROWS[kind])
      violations.push(
        `${label}: the Layers tree marks ${marked} of its rows beside a ${kind}, not ${MARKED_ROWS[kind]}`,
      );
  }
  for (const kind of SELECTION_KINDS)
    if (!shown.has(kind)) violations.push(`no Inspect copy shows a ${kind}`);
  return violations;
}
