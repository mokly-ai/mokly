/**
 * Scroll an element to the start of its own scroller only. A native
 * `scrollIntoView` also scrolls every ancestor scroller, the host's page
 * included, so an embedded shell would push the host's layout out of place
 * whenever the nearest scroller cannot bring the element to its start.
 */

const SCROLLING = new Set(["auto", "scroll", "overlay"]);

/** The nearest ancestor that scrolls its content vertically, if any. */
function scrollerOf(element: Element): Element | undefined {
  const view = element.ownerDocument.defaultView;
  if (!view) return undefined;
  for (let at = element.parentElement; at; at = at.parentElement) {
    if (SCROLLING.has(view.getComputedStyle(at).overflowY)) return at;
  }
  return undefined;
}

/**
 * Bring the element's top edge, less its `scroll-margin-top`, to the top of
 * its nearest scroller, as far as that scroller can move. No other scroller
 * and no page scroll moves.
 */
function scrollToStartWithin(element: Element): void {
  const scroller = scrollerOf(element);
  const view = element.ownerDocument.defaultView;
  if (!scroller || !view) return;
  const margin =
    Number.parseFloat(view.getComputedStyle(element).scrollMarginTop) || 0;
  const top =
    element.getBoundingClientRect().top -
    scroller.getBoundingClientRect().top -
    scroller.clientTop -
    margin;
  scroller.scrollTop += top;
}

/**
 * Scroll the element to the start of its scroller once it has a box: at
 * once while it shows, or when a hidden tab or a closed sheet that holds it
 * shows again. The returned function drops a request that still waits.
 */
export function scrollToStartWhenShown(element: Element): () => void {
  if (element.getClientRects().length > 0) {
    scrollToStartWithin(element);
    return () => undefined;
  }
  const Observer = element.ownerDocument.defaultView?.ResizeObserver;
  if (!Observer) return () => undefined;
  const observer = new Observer(() => {
    if (element.getClientRects().length === 0) return;
    observer.disconnect();
    scrollToStartWithin(element);
  });
  observer.observe(element);
  return () => observer.disconnect();
}
