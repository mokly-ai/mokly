/**
 * Scroll an element to the start of its own scroller only. A native
 * `scrollIntoView` also scrolls every ancestor scroller, the host's page
 * included, so an embedded shell would push the host's layout out of place
 * whenever the scroller cannot bring the element to its start.
 */

/**
 * Bring the element's top edge, less its `scroll-margin-top`, to the top of
 * `scroller`, which holds it, as far as that scroller can move. No other
 * scroller and no page scroll moves.
 */
export function scrollToStartWithin(scroller: Element, element: Element): void {
  const view = element.ownerDocument.defaultView;
  if (!view) return;
  const margin =
    Number.parseFloat(view.getComputedStyle(element).scrollMarginTop) || 0;
  const top =
    element.getBoundingClientRect().top -
    scroller.getBoundingClientRect().top -
    scroller.clientTop -
    margin;
  scroller.scrollTop += top;
}
