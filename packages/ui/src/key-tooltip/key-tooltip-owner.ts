/**
 * The one shown key tooltip of each document. A tooltip that shows claims its
 * document, which hides the tooltip that showed before, so at most one key
 * tooltip shows in a document. `hideKeyTooltips` hides the shown one, such as
 * for an Escape that the document itself does not hear.
 */

/** The hide of the shown key tooltip of each document. */
const shown = new WeakMap<Document, () => void>();

/** Make `hide` the shown tooltip of `document`, and hide the one before. */
export function claimKeyTooltip(document: Document, hide: () => void): void {
  const before = shown.get(document);
  shown.set(document, hide);
  if (before !== undefined && before !== hide) before();
}

/** Forget `hide`, while it is still the shown tooltip of `document`. */
export function releaseKeyTooltip(document: Document, hide: () => void): void {
  if (shown.get(document) === hide) shown.delete(document);
}

/**
 * Hide the shown key tooltip of a document, such as for the shell's Escape,
 * which also runs for an Escape that a canvas frame forwards.
 */
export function hideKeyTooltips(document: Document): void {
  const hide = shown.get(document);
  shown.delete(document);
  hide?.();
}
