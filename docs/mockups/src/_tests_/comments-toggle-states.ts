import type { Node } from "./agent-tab-page";
import { attribute, byClass, elements } from "./design-site-test-helpers";

/**
 * What each Comments control in a drawn page's bar says of the comments
 * panel, through `aria-expanded`: one value for each bar composition that
 * the page draws, and none where the page draws no control.
 */
export function toggleStates(page: Node): (string | undefined)[] {
  return byClass(page, "fo-comments-toggle").flatMap((toggle) =>
    elements(
      toggle,
      (element) => attribute(element, "aria-expanded") !== undefined,
    ).map((element) => attribute(element, "aria-expanded")),
  );
}
