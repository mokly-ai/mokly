/** External web links: the rules that both frame transports share. No React. */

import { closestLink, propertyOf } from "../dom_methods.js";
import type { FrameEvent, FrameNavigation } from "../frame_adapter.js";
import type { PageNode } from "../page_types.js";

import { frameLinkActivation } from "./activation.js";

/** The longest external link address that a frame reports. */
export const EXTERNAL_URL_LIMIT = 2048;

/** An absolute `http` or `https` URL, in the normalized form of the URL parser. */
export function webUrl(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value.length > EXTERNAL_URL_LIMIT ||
    !/^https?:\/\//.test(value)
  )
    return false;
  try {
    return new URL(value).href === value;
  } catch {
    return false;
  }
}

/** A web URL on an origin other than the frame document's own origin. */
export function externalUrl(
  value: unknown,
  frameOrigin: string,
): value is string {
  return webUrl(value) && new URL(value).origin !== frameOrigin;
}

/**
 * The address of an activated external link of `doc`, or `undefined` when the
 * activation is not one. A download, an Alt activation, and a click that page
 * script dispatches stay native.
 */
export function externalLinkActivation(
  event: MouseEvent,
  doc: PageNode<Document>,
): string | undefined {
  if (!event.isTrusted) return;
  const link = closestLink(event, "a[href], area[href]");
  if (
    !link ||
    propertyOf(link, "ownerDocument") !== doc ||
    !frameLinkActivation(event, link.hasAttribute("download"))
  )
    return;
  let href: string;
  try {
    href = new URL(link.getAttribute("href")!, propertyOf(doc, "baseURI")).href;
  } catch {
    return;
  }
  return externalUrl(href, new URL(propertyOf(doc, "URL")).origin)
    ? href
    : undefined;
}

/** A frame event that a link activation causes. */
export type LinkEvent = Extract<
  FrameEvent,
  { type: "navigation" | "external-link" }
>;

/**
 * The event of a link activation: the catalogue navigation that `navigate`
 * finds, or else an external link of `doc`, or `undefined` for neither.
 */
export function linkEvent(
  event: MouseEvent,
  doc: PageNode<Document>,
  navigate: (event: MouseEvent) => FrameNavigation | undefined,
): LinkEvent | undefined {
  const navigation = navigate(event);
  if (navigation) return { type: "navigation", navigation };
  const url = externalLinkActivation(event, doc);
  return url ? { type: "external-link", url } : undefined;
}
