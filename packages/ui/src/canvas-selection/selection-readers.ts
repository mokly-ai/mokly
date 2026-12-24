/**
 * The readers of a drawn canvas selection and of a drawn hover outline, for a
 * host that places the selection in view or keeps other layers clear of the
 * marks: the boxes of the selection's marks, the box of its name tag, and
 * the areas that the marks of either paint. Each length is in CSS pixels
 * from the viewport. A mark that the canvas hides, such as a tag below 60%
 * zoom, gives no box.
 */

/**
 * The outline's ring outside the selected box, as the stylesheet draws it in
 * `canvas-selection.css`, with half a pixel more for its anti-aliased edge.
 */
const SELECTION_RING = 2;

/** The ring of the hover outline, which the same stylesheet draws, likewise. */
const HOVER_RING = 1.5;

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
 * The areas that an outline's marks paint: a ring of the width around its
 * box, and each part inside it that shows.
 */
function markAreas(outline: Element, width: number): DOMRect[] {
  const box = outline.getBoundingClientRect();
  const left = box.left - width;
  const across = box.width + 2 * width;
  const ring =
    box.width > 0 || box.height > 0
      ? [
          new DOMRect(left, box.top - width, across, width),
          new DOMRect(left, box.bottom, across, width),
          new DOMRect(left, box.top, width, box.height),
          new DOMRect(box.right, box.top, width, box.height),
        ]
      : [];
  return [...ring, ...[...outline.querySelectorAll("*")].flatMap(shown)];
}

/**
 * The areas that a drawn selection's marks paint, for a host that keeps them
 * clear of a layer over the frame, such as a highlight's scrim: the ring of
 * the outline around the box, and each handle and tag that shows. The box
 * itself paints nothing, so the document inside it keeps the look that the
 * layer gives it.
 */
export function canvasSelectionMarkAreas(selection: Element): DOMRect[] {
  return markAreas(selection, SELECTION_RING);
}

/**
 * The areas that a drawn hover outline's marks paint, for the same host: the
 * ring of the outline around the box, and the name tag if it shows.
 */
export function canvasHoverMarkAreas(outline: Element): DOMRect[] {
  return markAreas(outline, HOVER_RING);
}
