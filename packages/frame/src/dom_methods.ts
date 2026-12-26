/** The DOM methods and properties that the frame code and the viewer use on the nodes of a page. */

import type {
  PageComment,
  PageDocument,
  PageElement,
  PageGlobal,
  PageLink,
  PageMethods,
  PageNode,
  PageTemplate,
  PageText,
  PageValue,
} from "./page_types.js";

/**
 * A DOM property of a node, read from its prototype, because the page can
 * hide it on the node. A control of a form hides a member of the form behind
 * its name, and a named image, form, or frame hides one of the document. A
 * walk over many nodes gives the element prototype as `from`, which reads
 * faster.
 */
export function propertyOf<N extends object, K extends keyof N>(
  node: N,
  name: K,
  from?: object,
): N[K];
export function propertyOf<N extends Node, K extends keyof N>(
  node: PageNode<N>,
  name: K,
  from?: object,
): PageValue<N[K]>;
export function propertyOf(
  node: object,
  name: PropertyKey,
  from: object = Object.getPrototypeOf(node) as object,
): unknown {
  return Reflect.get(from, name, node);
}

/**
 * The members of a document, read from its prototype for the same reason.
 * The frame code makes one such object at its start, and uses it in place of
 * the document.
 */
export const pageDocument = (doc: PageNode<Document>): PageDocument =>
  new Proxy({} as PageDocument, {
    get(_, name): unknown {
      const value: unknown = propertyOf(doc, name as keyof Document);
      return typeof value === "function" ? value.bind(doc) : value;
    },
  });

/** The window of a node's document. */
export const windowOf = (node: PageNode): PageGlobal =>
  propertyOf(propertyOf(node, "ownerDocument")!, "defaultView")!;

/**
 * The methods of a page's elements, each called with its element as the
 * receiver. No call reads a method from the element.
 */
export const elementMethods = (win: PageGlobal): PageMethods =>
  win.Element.prototype;

/** The DOM node itself, only for a browser API that takes a node. */
export const domNode = <N extends Node>(node: PageNode<N>): N =>
  node as Node as N;

export const isElement = (node: PageNode, from?: object): node is PageElement =>
  propertyOf(node, "nodeType", from) === 1;

// Each function below reads a node plainly. It is right only because no name
// can hide a member that it reads, or because the hidden value is no match.

/** Whether a node is a text. The control of a form is no node type. */
export const isText = (node: PageNode): node is PageText =>
  (node as Node).nodeType === 3;

/** Whether a node is a comment. The control of a form is no node type. */
export const isComment = (node: PageNode): node is PageComment =>
  (node as Node).nodeType === 8;

/** The tags that the frame code looks for. None of them is `form`. */
type PlainTag =
  | "a"
  | "area"
  | "body"
  | "details"
  | "foreignObject"
  | "input"
  | "noscript"
  | "select"
  | "template"
  | "textarea";

/** The tag of an element, for a comparison with a tag that is no form. */
export const tagOf = (node: PageNode): PlainTag | undefined =>
  (node as Element).localName as PlainTag | undefined;

/** Whether an element is the HTML element of a tag that is no form. */
export const isHtml = (node: PageNode, tag: PlainTag): boolean =>
  tagOf(node) === tag &&
  (node as Element).namespaceURI === "http://www.w3.org/1999/xhtml";

export const isLink = (node: PageNode): node is PageLink =>
  ["a", "area"].includes(tagOf(node)!);

export const isTemplate = (node: PageNode): node is PageTemplate =>
  isHtml(node, "template");

/** The node that an event has as its target, or null for none. */
export const targetOf = ({ target }: Pick<Event, "target">): PageNode | null =>
  target as Node | null;

/** The target of an event, or its nearest ancestor, that matches a selector. */
export const closestToTarget = (
  event: Pick<Event, "target">,
  selector: string,
): PageElement | null => {
  const node = targetOf(event);
  return node && isElement(node)
    ? elementMethods(windowOf(node)).closest.call(node, selector)
    : null;
};

/** The link with an address that an event targets, or that holds its target. */
export const closestLink = (event: Pick<Event, "target">): PageLink | null =>
  closestToTarget(event, "a[href], area[href]") as PageLink | null;
