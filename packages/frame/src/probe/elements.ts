import { elementRequests } from "./element_requests.js";
import { layerAt, layerRoot, listLayers } from "./layer_walk.js";
import type { ProbeMetadata } from "./metadata.js";

/**
 * Whether a mutation can change the element layers or the region places: a
 * change of the tree, of a text, or of a marker outside the head, or a new
 * `id` or `class` value of an element in `body`.
 */
export const changesLayers = (
  doc: Document,
  { type, target, attributeName }: MutationRecord,
): boolean =>
  type === "attributes"
    ? (attributeName === "id" || attributeName === "class") &&
      target !== doc.body &&
      !!doc.body?.contains(target)
    : !doc.head?.contains(target);

/**
 * The element state of one document, which outlives the runtimes that a
 * same-origin mount starts for it. The frame binds a session id to each
 * element that it reports, in a list or in an event, for the life of the
 * document, and never gives an id twice.
 */
export function elementInspection(doc: Document) {
  const ids = new WeakMap<Element, number>();
  let elements = new Map<number, Element>();
  let last = 0;
  let scanned = false;
  const idOf = (element: Element): number => {
    let id = ids.get(element);
    if (id === undefined) ids.set(element, (id = ++last));
    elements.set(id, element);
    return id;
  };
  const inTree = (element: Element | undefined): element is Element => {
    const body = layerRoot(doc);
    return !!element && element !== body && !!body?.contains(element);
  };
  // A moved element keeps its id, so one scan of the tree finds an element
  // that the last list did not hold.
  const find = (id: number): Element => {
    let element = elements.get(id);
    if (!inTree(element) && !scanned) {
      scanned = true;
      for (const node of layerRoot(doc)?.querySelectorAll("*") ?? []) {
        const known = ids.get(node);
        if (known !== undefined) elements.set(known, node);
      }
      element = elements.get(id);
    }
    if (!inTree(element)) throw "missing-instance";
    return element;
  };
  return {
    ...elementRequests(doc, find),
    /** Forget what a change of the tree can make stale. */
    __invalidate() {
      scanned = false;
    },
    /** The session id of the innermost element with a layer that holds `target`. */
    __at(target: Element | null): number | undefined {
      const element = layerAt(doc, target);
      return element && idOf(element);
    },
    __layers(metadata: ProbeMetadata) {
      elements = new Map();
      scanned = false;
      return listLayers(doc, metadata, idOf);
    },
  };
}
