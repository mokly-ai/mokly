/**
 * The `mokly-instance` and `mokly-slot` comment markers of the comparison
 * contract. Any comment with either prefix matches; groups 2 to 4 (edge,
 * range number, attributes) are present only for a well-formed marker, and an
 * end marker carries no attributes.
 */
export const MARKER =
  /^mokly-(instance|slot):(?:(start|end) id="r-(0|[1-9]\d*)"((?: [a-z]+="[^"]*")*)$)?/;

/** A marker comment with its match of `MARKER`. */
export type MarkerComment = readonly [RegExpExecArray, Comment];

/** The match of a comment that `MARKER` matches, or none. */
export const markerOf = (node: Node): MarkerComment | undefined => {
  const match =
    node.nodeType === 8 ? MARKER.exec((node as Comment).data) : null;
  return match ? [match, node as Comment] : undefined;
};

/** Whether a node is an HTML `template` element. */
export const isTemplate = (node: Node): node is HTMLTemplateElement =>
  node.nodeType === 1 &&
  (node as Element).localName === "template" &&
  (node as Element).namespaceURI === "http://www.w3.org/1999/xhtml";

/**
 * The markers in the content of a `template`, and in the content of each
 * template inside it, in tree order. The tree of a document does not hold
 * the content of a parsed template.
 */
export const contentMarkers = (
  template: HTMLTemplateElement,
): MarkerComment[] => {
  const found: MarkerComment[] = [];
  const { content } = template;
  const walker = content.ownerDocument.createTreeWalker(content, 129);
  for (let node: Node | null; (node = walker.nextNode());) {
    if (isTemplate(node))
      for (const marker of contentMarkers(node)) found.push(marker);
    const marker = markerOf(node);
    if (marker) found.push(marker);
  }
  return found;
};
