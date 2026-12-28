import { isElement, propertyOf, targetOf } from "../dom_methods.js";
import type { PageDocument, PageElement } from "../page_types.js";

import type { elementInspection } from "./elements.js";
import type { inspection } from "./inspection.js";
import type { ProbeRuntimeEvent } from "./runtime_types.js";

type Hit = Omit<Extract<ProbeRuntimeEvent, { type: "hover" }>, "type">;

function activationTarget(event: MouseEvent): PageElement | null | undefined {
  if (event.type !== "click" || event.detail || event.clientX || event.clientY)
    return undefined;
  const node = targetOf(event);
  if (!node || isElement(node)) return node;
  return propertyOf(node, "parentElement") ?? null;
}

export const runtimePoint = (
  doc: PageDocument,
  reader: ReturnType<typeof inspection>,
  elements: ReturnType<typeof elementInspection> | undefined,
  flushMutations: () => void,
  handleInstanceBoxLimit: (error: unknown) => boolean,
) => {
  /**
   * The hit of a pointer event, with the session id of the element under the
   * pointer when its target has a layer.
   */
  return (event: MouseEvent | null, keys?: readonly string[]): Hit => {
    if (!event) return { key: null, boxes: [] };
    if (elements) flushMutations();
    const target = activationTarget(event);
    const element = elements?.__at(
      target === undefined
        ? doc.elementFromPoint(event.clientX, event.clientY)
        : target,
    );
    let instance: Hit;
    try {
      instance = reader.__hit(event, target, keys);
    } catch (error) {
      if (!handleInstanceBoxLimit(error)) throw error;
      instance = { key: null, boxes: [] };
    }
    return element === undefined ? instance : { ...instance, element };
  };
};
