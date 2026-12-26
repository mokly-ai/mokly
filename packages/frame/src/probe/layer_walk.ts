import {
  elementMethods,
  isComment,
  isElement,
  isHtml,
  isTemplate,
  isText,
  propertyOf,
} from "../dom_methods.js";
import type {
  PageDocument,
  PageElement,
  PageNode,
  PageSection,
  PageTemplate,
} from "../page_types.js";

import { contentMarkers, MARKER } from "./markers.js";
import type { ProbeMetadata } from "./metadata.js";
import type { WireLayer, WireLayers, WirePlace } from "./schema.js";
import { MAX_LAYERS } from "./values.js";

/** The namespaces of codes 0 to 2. Any other namespace, or none, is code 3. */
const NAMESPACES: readonly (string | null)[] = [
  "http://www.w3.org/1999/xhtml",
  "http://www.w3.org/2000/svg",
  "http://www.w3.org/1998/Math/MathML",
];
/** The own-text digest of an element without own text. */
const NO_TEXT = 2166136261;
const encoder = new TextEncoder();

/** The HTML `body` whose descendants have layers, or null. */
export const layerRoot = (doc: PageDocument): PageSection | null => {
  const body = doc.body;
  return body && isHtml(body, "body") ? body : null;
};

/**
 * The innermost element with a layer that holds `target`. A `template` and
 * its content, and the content of a `noscript`, have no layer.
 */
export const layerAt = (
  doc: PageDocument,
  target: PageElement | null,
): PageElement | undefined => {
  const body = layerRoot(doc);
  let found: PageElement | undefined;
  for (
    let node = target;
    node !== body;
    node = propertyOf(node, "parentElement")
  ) {
    if (!node || !body) return;
    if (isHtml(node, "template")) found = undefined;
    else if (isHtml(node, "noscript")) found = node;
    else found ??= node;
  }
  return found;
};

/** FNV-1a over the UTF-8 bytes of the own text, after whitespace runs fold. */
const textDigest = (text: string): number => {
  let hash = NO_TEXT;
  const own = text.replace(/[\t\n\f\r ]+/g, " ").replace(/^ | $/g, "");
  for (const byte of encoder.encode(own))
    hash = Math.imul(hash ^ byte, 16777619) >>> 0;
  return hash;
};
/** The first 1,024 code points of a value. */
const cut = (value: string): string =>
  value.length > 1024 ? [...value].slice(0, 1024).join("") : value;

interface Level {
  __node: PageNode;
  /** The index of the nearest layer that holds this level, or -1 for `body`. */
  __holder: number;
  /** Whether the children of this level can have layers. */
  __open: boolean;
  /** The own text so far, for an element with a layer and own text. */
  __text?: string;
}

/**
 * List the element layers of the document in tree order, and the place of
 * each region of `metadata` that holds no layer. The caller authenticates
 * the region markers first. `idOf` gives each element its session id.
 */
export function listLayers(
  doc: PageDocument,
  metadata: ProbeMetadata,
  idOf: (element: PageElement) => number,
): WireLayers {
  const body = doc.body;
  const from = elementMethods(doc.defaultView!);
  const { getAttribute } = from;
  const attribute = (element: PageElement, name: string): string | null => {
    const value = getAttribute.call(element, name);
    return value === null ? null : cut(value);
  };
  // A component page's root region holds the content of `body`, which is
  // the only place of layers, outside every marked region.
  const root = metadata.ranges[0]?.join() === "," ? 0 : null;
  const layers: WireLayer[] = [];
  const children: number[] = [];
  const starts: [number | null, number][] = [];
  // Each template of the tree, with its place.
  const templates: [PageTemplate, [number | null, number]][] = [];
  const holds: boolean[] = [];
  const regions: number[] = [];
  let top = 0;
  const placeIn = ({ __holder: holder }: Level): [number | null, number] =>
    holder < 0 ? [null, top] : [layers[holder]![0], children[holder]!];
  const stack: Level[] = [];
  let level: Level = { __node: doc.getRootNode(), __holder: -1, __open: false };
  let node = doc.firstChild;
  for (;;) {
    if (!node) {
      const done = level;
      if (done.__text) layers[done.__holder]![7] = textDigest(done.__text);
      const parent = stack.pop();
      if (!parent) break;
      level = parent;
      node = propertyOf(done.__node, "nextSibling", from);
      continue;
    }
    if (isText(node)) {
      if (level.__text !== undefined) level.__text += node.data;
    } else if (isComment(node)) {
      const match = MARKER.exec(node.data);
      if (match?.[2] === "start") {
        const region = Number(match[3]);
        starts[region] = placeIn(level);
        regions.push(region);
      } else if (match?.[2]) regions.pop();
    } else if (isElement(node, from)) {
      const element = node;
      let next: Level;
      if (element === body) {
        if (root !== null) starts[root] = [null, 0];
        next = {
          __node: node,
          __holder: -1,
          __open: element === layerRoot(doc),
        };
      } else if (!level.__open || isTemplate(element)) {
        if (isTemplate(element)) templates.push([element, placeIn(level)]);
        next = { __node: node, __holder: level.__holder, __open: false };
      } else {
        if (layers.length >= MAX_LAYERS) throw "limit";
        const region = regions.at(-1) ?? root;
        if (region !== null) holds[region] = true;
        const namespace = NAMESPACES.indexOf(
          propertyOf(element, "namespaceURI", from),
        );
        const { __holder: holder } = level;
        layers.push([
          idOf(element),
          cut(propertyOf(element, "localName", from)),
          namespace < 0 ? 3 : (namespace as 0 | 1 | 2),
          holder < 0 ? null : layers[holder]![0],
          region === null ? null : `r-${region}`,
          attribute(element, "id"),
          attribute(element, "class"),
          NO_TEXT,
        ]);
        children.push(0);
        if (holder < 0) top++;
        else children[holder]!++;
        // A noscript has a layer, but no own text and no layers inside.
        const noscript = isHtml(element, "noscript");
        next = { __node: node, __holder: layers.length - 1, __open: !noscript };
        if (!noscript) next.__text = "";
      }
      stack.push(level);
      level = next;
      node = propertyOf(element, "firstChild", from);
      continue;
    }
    node = propertyOf(node, "nextSibling", from);
  }
  // A region that holds a layer, also only in a region inside it, has no place.
  for (let index = metadata.ranges.length - 1; index > 0; index--) {
    const parent = metadata.ranges[index]![1];
    if (holds[index] && parent !== null) holds[parent] = true;
  }
  // A region whose markers the tree lacks has the place of the template
  // whose content holds them.
  if (metadata.ranges.some((_, index) => !starts[index]))
    for (const [template, place] of templates)
      for (const [match] of contentMarkers(doc, template))
        if (match[2] === "start") starts[Number(match[3])] ??= place;
  const places: WirePlace[] = [];
  metadata.ranges.forEach((_, index) => {
    if (!holds[index]) places.push([`r-${index}`, ...starts[index]!]);
  });
  return { layers, places };
}
