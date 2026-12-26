import { isComment, isTemplate } from "../dom_methods.js";
import type {
  PageComment,
  PageNode,
  PageTemplate,
  PageWalker,
} from "../page_types.js";

/**
 * The `mokly-instance` and `mokly-slot` comment markers of the comparison
 * contract. Any comment with either prefix matches; groups 2 to 4 (edge,
 * range number, attributes) are present only for a well-formed marker, and an
 * end marker carries no attributes.
 */
export const MARKER =
  /^mokly-(instance|slot):(?:(start|end) id="r-(0|[1-9]\d*)"((?: [a-z]+="[^"]*")*)$)?/;

/** A marker comment with its match of `MARKER`. */
export type MarkerComment = readonly [RegExpExecArray, PageComment];

/** The match of a comment that `MARKER` matches, or none. */
export const markerOf = (node: PageNode): MarkerComment | undefined => {
  if (!isComment(node)) return;
  const match = MARKER.exec(node.data);
  return match ? [match, node] : undefined;
};

/**
 * The markers in the content of a `template`, and in the content of each
 * template inside it, in tree order. The tree of a document does not hold
 * the content of a parsed template.
 */
export const contentMarkers = (template: PageTemplate): MarkerComment[] => {
  const found: MarkerComment[] = [];
  const { content } = template;
  // A template has its own document, which no element names.
  const walker: PageWalker = content.ownerDocument.createTreeWalker(
    content,
    129,
  );
  for (let node: PageNode | null; (node = walker.nextNode());) {
    if (isTemplate(node))
      for (const marker of contentMarkers(node)) found.push(marker);
    const marker = markerOf(node);
    if (marker) found.push(marker);
  }
  return found;
};
