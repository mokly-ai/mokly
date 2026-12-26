/** The DOM methods and properties that the frame code and the viewer use on the nodes of a page. */

/**
 * The methods of a document's elements, each called with its element as the
 * receiver. The control of a form can hide a method of the form behind its
 * name, so no call reads a method from the element.
 */
export const elementMethods = (doc: Document): Element =>
  (doc.defaultView as Window & typeof globalThis).Element.prototype;

/**
 * A DOM property of a node, read from its prototype for the same reason. A
 * plain read is right only where the value that hides the property gives the
 * same result, such as a comparison with a tag that is no form. A walk over
 * many nodes gives the element prototype as `from`, which reads faster.
 */
export const propertyOf = <N extends object, K extends keyof N>(
  node: N,
  name: K,
  from: object = Object.getPrototypeOf(node) as N,
): N[K] => Reflect.get(from, name, node) as N[K];

/** The target of an event, or its nearest ancestor, that matches a selector. */
export const closestToTarget = (
  { target }: Pick<Event, "target">,
  selector: string,
): Element | null => {
  const node = target as Node | null;
  return node && propertyOf(node, "nodeType") === 1
    ? elementMethods(propertyOf(node, "ownerDocument")!).closest.call(
        node,
        selector,
      )
    : null;
};
