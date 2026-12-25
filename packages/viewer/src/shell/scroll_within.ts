/**
 * Scroll an element into view in its own scroller only. A native
 * `scrollIntoView` also scrolls every ancestor scroller, the host's page
 * included, so an embedded shell would push the host's layout out of place
 * whenever the scroller cannot bring the element into view.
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

/**
 * Scroll `scroller`, which holds the element, the least distance that brings
 * the element into view, as `scrollIntoView` with `block: "nearest"` does. The
 * element's `scroll-margin` and the scroller's `scroll-padding` keep their
 * room. No other scroller and no page scroll moves.
 */
export function scrollToNearestWithin(
  scroller: Element,
  element: Element,
): void {
  const box = element.getBoundingClientRect();
  const pane = scroller.getBoundingClientRect();
  const margin = sides(element, "scroll-margin");
  const padding = sides(scroller, "scroll-padding");
  const top = pane.top + scroller.clientTop;
  const left = pane.left + scroller.clientLeft;
  scroller.scrollTop += nearest(
    box.top - margin.top - (top + padding.top),
    box.bottom + margin.bottom - (top + scroller.clientHeight - padding.bottom),
  );
  scroller.scrollLeft += nearest(
    box.left - margin.left - (left + padding.left),
    box.right + margin.right - (left + scroller.clientWidth - padding.right),
  );
}

/**
 * The least scroll that shows an element whose edges stand `start` and `end`
 * after the two edges of the view. An element that lies inside the view, or
 * that fills it, stays.
 */
function nearest(start: number, end: number): number {
  if (start < 0 && end < 0) return Math.max(start, end);
  if (start > 0 && end > 0) return Math.min(start, end);
  return 0;
}

/** The computed lengths of a property's four sides. `auto` counts as none. */
function sides(element: Element, property: "scroll-margin" | "scroll-padding") {
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  const side = (name: string) =>
    Number.parseFloat(style?.getPropertyValue(`${property}-${name}`) ?? "") ||
    0;
  return {
    top: side("top"),
    right: side("right"),
    bottom: side("bottom"),
    left: side("left"),
  };
}
