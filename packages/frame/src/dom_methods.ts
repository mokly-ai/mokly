/** The DOM methods that the frame code calls on the elements of a page. */

/**
 * The methods of a document's elements, each called with its element as the
 * receiver. The control of a form can hide a method of the form behind its
 * name, so no call reads a method from the element.
 */
export const elementMethods = (doc: Document): Element =>
  (doc.defaultView as Window & typeof globalThis).Element.prototype;

/** The target of an event, or its nearest ancestor, that matches a selector. */
export const closestToTarget = (
  { target }: Pick<Event, "target">,
  selector: string,
): Element | null => {
  const node = target as Node | null;
  return node?.nodeType === 1
    ? elementMethods(node.ownerDocument!).closest.call(node, selector)
    : null;
};
