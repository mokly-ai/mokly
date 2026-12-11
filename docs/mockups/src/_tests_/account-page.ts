/**
 * The readers that the account panel's tests share: every view one page is
 * drawn in, the panel's heading with the line beneath it, the links inside
 * the panel and the lines of an approval's access list.
 */

import type { Scheme, Viewport } from "./catalogue-paths";
import { byClass, elements, label } from "./design-site-test-helpers";
import { destination, drawnPage } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";

/** Every view one page is drawn in. */
export const views = [
  ["mobile", "light"],
  ["mobile", "dark"],
  ["desktop", "light"],
  ["desktop", "dark"],
] as const satisfies readonly (readonly [Viewport, Scheme])[];

/** One page in every view, each with the name a failure reports. */
export function drawings(id: string): [string, DrawnPage][] {
  return views.map(([viewport, scheme]) => [
    id + " " + viewport + " " + scheme,
    drawnPage(id, viewport, scheme),
  ]);
}

/** The panel's one heading and the line beneath it, when it has one. */
export function heading(page: DrawnPage): [string, string | undefined] {
  const [title] = byClass(page.main, "fo-account-heading").flatMap((block) =>
    block.childNodes.filter(
      (node) => "tagName" in node && node.tagName === "h1",
    ),
  );
  const [line] = byClass(page.main, "fo-account-detail");
  return [title ? label(title) : "", line ? label(line) : undefined];
}

/**
 * Every link inside the account panel, as its text and where it leads. The
 * catalogue's own links below the artboard are not the screen's.
 */
export function panelLinks(page: DrawnPage): [string, string | undefined][] {
  return byClass(page.main, "fo-account-panel").flatMap((panel) =>
    elements(panel, (element) => element.tagName === "a").map(
      (link): [string, string | undefined] => [label(link), destination(link)],
    ),
  );
}

/** The lines of the access list that an approval draws, in order. */
export function accessItems(page: DrawnPage): string[] {
  return byClass(page.main, "fo-access-list").flatMap((list) =>
    elements(list, (element) => element.tagName === "li").map(label),
  );
}
