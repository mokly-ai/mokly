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
export function scrollToStartWithin(element: Element): void {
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
