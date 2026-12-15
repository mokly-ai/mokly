/**
 * The readers of a drawn canvas selection, for a host that places the
 * selection in view or keeps other layers clear of its marks: the boxes of
 * its marks, the box of its name tag, and the areas that its marks paint.
 * Each length is in CSS pixels from the viewport. A mark that the canvas
 * hides, such as a tag below 60% zoom, gives no box.
 */

/**
 * The outline's ring outside the selected box, as the stylesheet draws it in
 * `canvas-selection.css`, with half a pixel more for its anti-aliased edge.
 */
const RING = 2;

/** The box of a part that shows, if it has one. */
function shown(part: Element): DOMRect[] {
  const box = part.getBoundingClientRect();
  return box.width > 0 || box.height > 0 ? [box] : [];
}

/**
 * The boxes of a drawn selection's marks that show: its outline, its
 * handles, and its tags, for a host that places the selection in view.
 */
export function canvasSelectionBoxes(selection: Element): DOMRect[] {
  return [selection, ...selection.querySelectorAll("*")].flatMap(shown);
}

/**
 * The box of a drawn selection's name tag, if it shows. A selected frame has
 * no name tag, because its own label names it.
 */
export function canvasSelectionNameTag(
  selection: Element,
): DOMRect | undefined {
  const tag = selection.querySelector(".mbk-canvas-selection-name");
  return tag ? shown(tag)[0] : undefined;
}

/**
 * The areas that a drawn selection's marks paint, for a host that keeps them
 * clear of a layer over the frame, such as a highlight's scrim: the ring of
 * the outline around the box, and each handle and tag that shows. The box
 * itself paints nothing, so the document inside it keeps the look that the
 * layer gives it.
 */
export function canvasSelectionMarkAreas(selection: Element): DOMRect[] {
  const box = selection.getBoundingClientRect();
  const ring =
    box.width > 0 || box.height > 0
      ? [
          new DOMRect(
            box.left - RING,
            box.top - RING,
            box.width + 2 * RING,
            RING,
          ),
          new DOMRect(box.left - RING, box.bottom, box.width + 2 * RING, RING),
          new DOMRect(box.left - RING, box.top, RING, box.height),
          new DOMRect(box.right, box.top, RING, box.height),
        ]
      : [];
  return [...ring, ...[...selection.querySelectorAll("*")].flatMap(shown)];
}
