/**
 * Fakes for the comparison scroll controller: scrollers that clamp to their
 * range and queue scroll events the way a browser dispatches them later, and
 * frames whose documents commit, parse and load on demand.
 */

import { withMembers } from "../../../tests/helpers/document_members.js";

/** An element that has its members on its prototype, as a DOM element has. */
export const fakeTarget = <T extends object>(members: T): T =>
  Object.create(members) as T;

/**
 * Hide members of an element or a document, as controls with their names do
 * on a form, and images with their names on a document.
 */
export function nameControls(node: object, ...names: string[]): void {
  for (const name of names)
    Object.defineProperty(node, name, { value: { localName: "input" } });
}

/** Scroll events queued by writes, dispatched by `flushScrolls`. */
const queued = new Set<FakeScroller>();

/** Scrollers still animating a smooth scroll, advanced by `stepAnimations`. */
const animating = new Set<FakeScroller>();

interface Target {
  left?: number | undefined;
  top?: number | undefined;
}

/**
 * A scroll container with a fixed client size and an adjustable content size.
 * With `smooth` set, as CSS `scroll-behavior: smooth` does, plain writes and
 * `scrollTo` without `behavior: "instant"` animate instead of landing at once.
 */
export class FakeScroller extends EventTarget {
  contentHeight: number;
  contentWidth: number;
  /** A right-to-left scroller's horizontal offset runs from 0 down to minus its range. */
  rtl = false;
  smooth = false;
  #animation: Target | undefined;
  readonly #size: { height: number; width: number };
  #left = 0;
  #top = 0;

  constructor(size: { height: number; width: number }, content = size) {
    super();
    this.#size = { ...size };
    this.contentHeight = content.height;
    this.contentWidth = content.width;
  }

  get clientHeight(): number {
    return this.#size.height;
  }

  set clientHeight(value: number) {
    this.#size.height = value;
  }

  get clientWidth(): number {
    return this.#size.width;
  }

  set clientWidth(value: number) {
    this.#size.width = value;
  }

  get scrollHeight(): number {
    return Math.max(this.clientHeight, this.contentHeight);
  }

  get scrollWidth(): number {
    return Math.max(this.clientWidth, this.contentWidth);
  }

  get scrollLeft(): number {
    return this.#left;
  }

  set scrollLeft(value: number) {
    this.#write({ left: value }, false);
  }

  get scrollTop(): number {
    return this.#top;
  }

  set scrollTop(value: number) {
    this.#write({ top: value }, false);
  }

  scrollTo(options: ScrollToOptions): void {
    this.#write(
      { left: options.left, top: options.top },
      options.behavior === "instant",
    );
  }

  /** A reader's own scroll, which lands at once. */
  userScroll(target: Target): void {
    this.#land(target);
  }

  /** Advance a smooth scroll half way, landing once it is within a pixel. */
  step(): void {
    const target = this.#animation;
    if (!target) return;
    const next = (from: number, to: number | undefined) =>
      to === undefined || Math.abs(to - from) <= 1
        ? to
        : from + (to - from) / 2;
    const left = next(this.#left, target.left);
    const top = next(this.#top, target.top);
    if (left === target.left && top === target.top) {
      this.#animation = undefined;
      animating.delete(this);
    }
    this.#land({ left, top });
  }

  /** Where scroll events for this scroller are dispatched. */
  eventTarget(): EventTarget {
    return this;
  }

  /** Dispatch the scroll event the browser queued for this scroller. */
  dispatchScroll(): void {
    this.eventTarget().dispatchEvent(new Event("scroll"));
  }

  #write(target: Target, instant: boolean): void {
    if (!this.smooth || instant) {
      this.#land(target);
      return;
    }
    this.#animation = { ...this.#animation, ...target };
    animating.add(this);
  }

  #land(target: Target): void {
    const clamp = (value: number, client: number, size: number) =>
      Math.min(Math.max(value, 0), size - client);
    const horizontal = (value: number) =>
      this.rtl
        ? Math.max(Math.min(value, 0), this.clientWidth - this.scrollWidth)
        : clamp(value, this.clientWidth, this.scrollWidth);
    const left =
      target.left === undefined ? this.#left : horizontal(target.left);
    const top =
      target.top === undefined
        ? this.#top
        : clamp(target.top, this.clientHeight, this.scrollHeight);
    if (left === this.#left && top === this.#top) return;
    this.#left = left;
    this.#top = top;
    queued.add(this);
  }
}

/** Advance every smooth scroll by one animation step. */
export function stepAnimations(): void {
  for (const scroller of [...animating]) scroller.step();
}

/** Dispatch every queued scroll event, as the next rendering update does. */
export function flushScrolls(): void {
  for (let pass = 0; pass < 10 && queued.size > 0; pass += 1) {
    const pending = [...queued];
    queued.clear();
    for (const scroller of pending) scroller.dispatchScroll();
  }
}

/** An inline style with the properties the controller writes. */
export class FakeStyle {
  height = "";
  transform = "";
  width = "";
  readonly properties = new Map<string, string>();

  setProperty(name: string, value: string): void {
    this.properties.set(name, value);
  }

  removeProperty(name: string): void {
    this.properties.delete(name);
  }
}

/** A shared viewport whose range follows its spacer's inline size. */
export class FakeViewport extends FakeScroller {
  readonly spacer = { style: new FakeStyle() };

  override get scrollHeight(): number {
    return (
      this.clientHeight + (Number.parseFloat(this.spacer.style.height) || 0)
    );
  }

  override get scrollWidth(): number {
    const excess = /calc\(100% \+ (-?[\d.]+)px\)/.exec(this.spacer.style.width);
    return this.clientWidth + (excess ? Number(excess[1]) : 0);
  }
}

/** The root scroller of a fake document, dispatching scroll at the document. */
class DocumentScroller extends FakeScroller {
  constructor(
    readonly owner: FakeDocument,
    size: { height: number; width: number },
  ) {
    super(size);
  }

  get ownerDocument(): FakeDocument {
    return this.owner;
  }

  override eventTarget(): EventTarget {
    return this.owner;
  }
}

/**
 * A presented document, with its DOM members on its prototype: its root may
 * await the parser.
 */
export class FakeDocument extends EventTarget {
  declare readonly URL: string;
  declare readonly fonts: EventTarget;
  canvas = { body: "rgba(0, 0, 0, 0)", root: "rgba(0, 0, 0, 0)" };
  readonly scroller: DocumentScroller;
  #body: { localName: string } | null = null;
  #root: { clientWidth: number; localName: string } | null = null;

  constructor(size: { height: number; width: number }) {
    super();
    this.scroller = new DocumentScroller(this, size);
    const getComputedStyle = (element: unknown) =>
      (element as { computed?: object }).computed ?? {
        backgroundColor:
          element === this.#root ? this.canvas.root : this.canvas.body,
      };
    withMembers(this, {
      URL: "about:srcdoc",
      defaultView: { getComputedStyle },
      fonts: new EventTarget(),
    });
  }

  get body() {
    return this.#body;
  }

  get documentElement() {
    return this.#root;
  }

  get scrollingElement(): DocumentScroller | null {
    return this.#root ? this.scroller : null;
  }

  /** Create the root and body, as the parser does, with a content size. */
  parse(content: { height: number; width: number }): void {
    this.#root = {
      clientWidth: this.scroller.clientWidth,
      localName: "html",
    };
    this.#body = { localName: "body" };
    this.scroller.contentHeight = content.height;
    this.scroller.contentWidth = content.width;
  }
}

/** A frame whose current window fires `pagehide` before a replacement. */
export class FakeFrame extends EventTarget {
  contentDocument: FakeDocument | { URL: string } = { URL: "about:blank" };
  contentWindow = new EventTarget();
  readonly style = new FakeStyle();

  /** Commit a replacement document, hiding the current window first. */
  commit(doc: FakeDocument): void {
    this.contentWindow.dispatchEvent(new Event("pagehide"));
    this.contentDocument = doc;
    this.contentWindow = new EventTarget();
  }

  /** Commit, parse and load a document in one step. */
  present(doc: FakeDocument, content: { height: number; width: number }): void {
    this.commit(doc);
    doc.parse(content);
    this.dispatchEvent(new Event("load"));
  }
}
