import type { PageDocument, PageElement, PageMutation } from "../page_types.js";

import { elementRequests } from "./element_requests.js";
import { layerAt, layerRoot, listLayers } from "./layer_walk.js";
import type { ProbeMetadata } from "./metadata.js";

/**
 * Whether a mutation can change the element layers or the region places: a
 * change of the tree, of a text, or of a marker outside the head, or a new
 * `id` or `class` value of an element in `body`.
 */
export const changesLayers = (
  doc: PageDocument,
  { type, target, attributeName }: PageMutation,
): boolean =>
  type === "attributes"
    ? (attributeName === "id" || attributeName === "class") &&
      target !== doc.body &&
      !!doc.body?.contains(target)
    : !doc.head?.contains(target);

/** The session ids of one mount, from 1: each call gives the next one. */
export const sessionIds = (): (() => number) => {
  let last = 0;
  return () => ++last;
};

/**
 * The element state of one document, which outlives the runtimes that a
 * same-origin mount starts for it. The frame binds a session id to each
 * element that it reports, in a list or in an event, for the life of the
 * document. `nextId` gives each new id, and a mount shares it between its
 * documents, so a mount never gives an id twice.
 */
export function elementInspection(doc: PageDocument, nextId = sessionIds()) {
  const ids = new WeakMap<PageElement, number>();
  // The element of each id that the frame met since the last change of the
  // tree. A change drops it, so it keeps no removed element alive.
  let elements = new Map<number, PageElement>();
  let scanned = false;
  const idOf = (element: PageElement): number => {
    let id = ids.get(element);
    if (id === undefined) ids.set(element, (id = nextId()));
    elements.set(id, element);
    return id;
  };
  const inTree = (element: PageElement | undefined): element is PageElement => {
    const body = layerRoot(doc);
    return !!element && element !== body && !!body?.contains(element);
  };
  // A moved element keeps its id, so one scan of the tree finds an element
  // that the frame did not meet since the last change.
  const find = (id: number): PageElement => {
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
  const reset = () => {
    elements = new Map();
    scanned = false;
  };
  return {
    ...elementRequests(doc, find),
    /** Forget what a change of the tree can make stale. */
    __invalidate: reset,
    /** The session id of the innermost element with a layer that holds `target`. */
    __at(target: PageElement | null): number | undefined {
      const element = layerAt(doc, target);
      return element && idOf(element);
    },
    __layers(metadata: ProbeMetadata) {
      reset();
      return listLayers(doc, metadata, idOf);
    },
  };
}
