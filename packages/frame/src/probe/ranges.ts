import { isTemplate } from "../dom_methods.js";
import type {
  PageComment,
  PageDocument,
  PageNode,
  PageRange,
  PageTemplate,
} from "../page_types.js";

import {
  contentMarkers,
  MARKER,
  markerOf,
  type MarkerComment,
} from "./markers.js";
import type { ProbeMetadata } from "./metadata.js";

/** A marker, and the `template` whose content holds it. */
type Marker = readonly [...MarkerComment, PageTemplate?];

/**
 * The markers of a document in tree order. The light tree gives the markers
 * of each region that it holds. The content of a `template` gives the
 * markers of each region that the light tree lacks, at the place of the
 * template, so a copy that a script stamps from a template wins over the
 * template's content. The region ids run from `first` to `regions` - 1.
 */
const documentMarkers = (
  doc: PageDocument,
  first: number,
  regions: number,
): readonly Marker[] => {
  const light: MarkerComment[] = [];
  const ids = new Set<string | undefined>();
  const walker = doc.createTreeWalker(doc.getRootNode(), 128);
  for (let node: PageNode | null; (node = walker.nextNode());) {
    const match = MARKER.exec((node as PageComment).data);
    if (!match) continue;
    light.push([match, node as PageComment]);
    ids.add(match[3]);
  }
  let lacks = false;
  for (let id = first; id < regions; id++) lacks ||= !ids.has(`${id}`);
  if (!lacks) return light;
  const markers: Marker[] = [];
  const nodes = doc.createTreeWalker(doc.getRootNode(), 129);
  for (let node: PageNode | null; (node = nodes.nextNode());) {
    if (isTemplate(node))
      for (const [match, comment] of contentMarkers(doc, node))
        if (!ids.has(match[3])) markers.push([match, comment, node]);
    const marker = markerOf(node);
    if (marker) markers.push(marker);
  }
  return markers;
};

/**
 * Authenticate the complete ordered marker forest, including otherwise
 * invisible slots. A component page's root region, the tuple `[null, null]`
 * at index 0, has no marker: it is the body's content, and every marked
 * region nests in it. A region whose markers only the content of a
 * `template` holds gets an empty range at the template.
 */
export const documentRanges = (
  doc: PageDocument,
  metadata: ProbeMetadata,
): PageRange[] => {
  if (metadata.error) throw metadata.error;
  const stack: number[] = [],
    ranges: PageRange[] = [],
    root = metadata.ranges[0]?.join() === "," ? 0 : null;
  let next = 0;
  if (root === 0)
    (ranges[next++] = doc.createRange()).selectNodeContents(doc.body!);
  for (const [match, node, template] of documentMarkers(
    doc,
    next,
    metadata.ranges.length,
  )) {
    const id = Number(match[3]),
      record = metadata.ranges[id],
      key = record?.[0];
    if (!match[2] || !record || (match[1] === "slot") !== (key === null))
      throw "invalid-boundary";
    if (match[2] === "start") {
      if (
        id !== next++ ||
        record[1] !== (stack.at(-1) ?? root) ||
        (key && !match[4]!.includes(` instance="${key}"`))
      )
        throw "invalid-boundary";
      const range = doc.createRange();
      if (template) range.setStartBefore(template);
      else range.setStartAfter(node);
      ranges[id] = range;
      stack.push(id);
    } else {
      if (match[4] || stack.pop() !== id) throw "invalid-boundary";
      if (!template) ranges[id]!.setEndBefore(node);
    }
  }
  if (stack.length || next !== metadata.ranges.length) throw "invalid-boundary";
  return ranges;
};
