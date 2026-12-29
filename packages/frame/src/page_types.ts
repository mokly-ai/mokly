/**
 * The types that the frame code gives to the nodes of a page. A named image,
 * form, or frame hides a member of its document, and a control hides a member
 * of its form. These types leave out such members, so a plain read of one does
 * not compile. `dom_methods.ts` gives the reads that a name cannot change.
 */

declare const domType: unique symbol;

/**
 * A node of a page, as the DOM type `N`. Each DOM node has the type, because
 * each one has the constant. No code reads it, because a name can hide it.
 */
export interface PageNode<N extends Node = Node> {
  readonly ELEMENT_NODE: unknown;
  readonly [domType]?: N;
}
export type PageElement = PageNode<Element>;

/** The nodes that a DOM list holds. */
export type PageNodes<N extends PageNode> = ArrayLike<N> & Iterable<N>;

/** A value of a DOM member, with the types above for its nodes. */
export type PageValue<T> = T extends Document
  ? PageNode<Document>
  : T extends Node
    ? PageNode<T>
    : T extends ArrayLike<infer N extends Node>
      ? PageNodes<PageNode<N>>
      : T extends Window
        ? PageGlobal
        : T;

/** A text or comment, which has no controls that hide its data. */
export interface PageText extends PageNode<Text> {
  readonly data: string;
  readonly parentElement: PageElement | null;
}
export interface PageComment extends PageNode<Comment> {
  readonly data: string;
}

/** An `a` or `area` element, which has no controls either. */
export type PageLink = PageElement &
  Pick<Element, "getAttribute" | "hasAttribute">;
export type PageTemplate = PageNode<HTMLTemplateElement> & {
  readonly content: PageNode<DocumentFragment> &
    Pick<DocumentFragment, "textContent">;
};
/** The `head` or the `body` of a document. */
export interface PageSection extends PageElement {
  contains(node: PageNode | null): boolean;
  querySelectorAll(selector: string): PageNodes<PageElement>;
}

/** The methods that the frame code calls on an element of a page. */
export interface PageMethods extends Pick<
  Element,
  | "getAttribute"
  | "getBoundingClientRect"
  | "getClientRects"
  | "matches"
  | "scrollBy"
> {
  checkVisibility?: Element["checkVisibility"];
  closest(selector: string): PageElement | null;
  contains(node: PageNode | null): boolean;
}

export interface PageRange extends Pick<
  Range,
  "endOffset" | "getClientRects" | "startOffset"
> {
  readonly commonAncestorContainer: PageNode;
  readonly endContainer: PageNode;
  readonly startContainer: PageNode;
  comparePoint(node: PageNode, offset: number): number;
  intersectsNode(node: PageNode): boolean;
  selectNodeContents(node: PageNode): void;
  setEndBefore(node: PageNode): void;
  setStartAfter(node: PageNode): void;
  setStartBefore(node: PageNode): void;
}

export interface PageWalker {
  currentNode: PageNode;
  nextNode(): PageNode | null;
}

export type PageMutation = Pick<MutationRecord, "attributeName" | "type"> & {
  readonly target: PageNode;
};

export interface PageWindow extends Pick<
  Window,
  | "addEventListener"
  | "innerHeight"
  | "innerWidth"
  | "removeEventListener"
  | "scrollBy"
  | "scrollX"
  | "scrollY"
> {
  readonly document: PageNode<Document>;
  getComputedStyle(element: PageElement, pseudo?: string): CSSStyleDeclaration;
}
export type PageGlobal = PageWindow &
  Pick<Window, "location"> &
  Pick<typeof globalThis, "DOMMatrix" | "Element"> & {
    readonly frameElement: unknown;
  };

declare const pageDocument: unique symbol;

/** The members of a page's document, read past the names in the page. */
export interface PageDocument extends Pick<
  Document,
  | "addEventListener"
  | "fonts"
  | "hasFocus"
  | "readyState"
  | "removeEventListener"
> {
  readonly [pageDocument]: true;
  readonly activeElement: PageElement | null;
  readonly body: PageSection | null;
  readonly defaultView: PageGlobal | null;
  readonly documentElement: PageElement | null;
  readonly firstChild: PageNode | null;
  readonly head: PageSection | null;
  readonly scrollingElement: PageElement | null;
  createRange(): PageRange;
  createTreeWalker(
    root: PageNode,
    show: number,
    filter?: (node: PageNode) => number,
  ): PageWalker;
  elementFromPoint(x: number, y: number): PageElement | null;
  elementsFromPoint(x: number, y: number): readonly PageElement[];
  /** The document itself, as a node. */
  getRootNode(): PageNode<Document>;
  querySelectorAll(selector: string): PageNodes<PageElement>;
}
