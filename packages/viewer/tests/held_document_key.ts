/**
 * The document key of a shell view, which the view's held family file gives.
 * It has no Node imports, so the browser harnesses use it too.
 */

import type { ShellCatalogueView } from "../src/catalogue/scoped_types.js";

/** The view's document key; the family file of the view must be held. */
export function heldDocumentKey(
  view: Pick<ShellCatalogueView, "documentKey">,
): string {
  if (view.documentKey.status !== "ready")
    throw new Error("Expected the view's family file to be held");
  return view.documentKey.value;
}
