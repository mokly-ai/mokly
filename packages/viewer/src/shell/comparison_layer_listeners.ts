/**
 * Listen to one comparison layer's presented document on behalf of its
 * section's scroll controller: the page's and every region's scroll through
 * one capturing listener, scroll keys, reader actions, the last pointer
 * target, and the loads, toggles and fonts that call for a new measurement.
 */

import { propertyOf } from "@mokly/frame/internal";

/** What a layer document reports to its section controller. */
export interface LayerDocumentEvents {
  /**
   * A reader action began in the document: pointer, wheel, touch or focus.
   * A wheel that the canvas takes is no action of the document.
   */
  acted(): void;
  /** A resource loaded, a disclosure toggled or fonts finished loading. */
  changed(): void;
  /** A key went down in the document, before its target sees it. */
  keyed(event: KeyboardEvent): void;
  /** The parser advanced; the root and body may exist now. */
  parsed(): void;
  /** The document itself or one of its elements scrolled. */
  scrolled(target: EventTarget | null): void;
}

/** One document's listeners and the last element a pointer pressed in it. */
export interface LayerDocumentListeners {
  /** The element the reader last pressed a pointer on, if any. */
  pointer(): Element | undefined;
  /** Remove every listener. */
  release(): void;
}

type Registration = [
  EventTarget,
  string,
  EventListener,
  AddEventListenerOptions,
];

/** The target of an event, when it is an element. */
export function targetElement(target: EventTarget | null): Element | undefined {
  return target && propertyOf(target as Node, "nodeType") === 1
    ? (target as Element)
    : undefined;
}

/** Listen to a layer document until the returned listeners are released. */
export function listenToLayerDocument(
  doc: Document,
  events: LayerDocumentEvents,
): LayerDocumentListeners {
  let pointer: Element | undefined;
  const acted = () => events.acted();
  const changed = () => events.changed();
  const parsed = () => events.parsed();
  const pressed = (event: Event) => {
    pointer = targetElement(event.target) ?? pointer;
    events.acted();
  };
  const keyed = (event: Event) => {
    events.acted();
    events.keyed(event as KeyboardEvent);
  };
  // A wheel that the canvas takes, the plain wheel of a frame that is not
  // active, is cancelled and stops before the document's listeners, so it
  // never reaches this listener of the bubble phase and claims no scroll.
  const wheeled = (event: Event) => {
    if (!event.defaultPrevented) events.acted();
  };
  const scrolled = (event: Event) => events.scrolled(event.target);
  const capture = { capture: true };
  const passive = { capture: true, passive: true };
  const registrations: Registration[] = [
    [doc, "readystatechange", parsed, {}],
    [doc, "scroll", scrolled, passive],
    [doc, "keydown", keyed, capture],
    [doc, "pointerdown", pressed, passive],
    [doc, "wheel", wheeled, { passive: true }],
    [doc, "touchstart", acted, passive],
    [doc, "focusin", acted, capture],
    [doc, "load", changed, capture],
    [doc, "toggle", changed, capture],
    [propertyOf(doc, "fonts"), "loadingdone", changed, {}],
  ];
  for (const [target, type, listener, options] of registrations)
    propertyOf(target, "addEventListener").call(
      target,
      type,
      listener,
      options,
    );
  return {
    pointer: () => pointer,
    release() {
      for (const [target, type, listener, options] of registrations)
        propertyOf(target, "removeEventListener").call(
          target,
          type,
          listener,
          options,
        );
    },
  };
}
