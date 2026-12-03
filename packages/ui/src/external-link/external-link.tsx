/**
 * A link that leaves the catalogue, such as the Storybook link of an entry's
 * Details. It opens a checked web address in a new tab without a referrer, so
 * the reader keeps their place in the catalogue. The external-link icon after
 * its words, and a label that only assistive technology reads, say so. A
 * static depiction leaves out the address: the link is then a picture of
 * itself, an anchor without an address that opens nothing and takes no
 * keyboard focus.
 */

import type { ReactNode } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";

/** What assistive technology reads after the link's words. */
const NEW_TAB_NOTE = " (opens in a new tab)";

/** The mark of an address that `webAddress` checked. No other module names it. */
const checked: unique symbol = Symbol("checked web address");

/**
 * An absolute `http:` or `https:` URL with a host and without user info.
 * Only `webAddress` makes one, so the link opens only a web page, also for an
 * address that a published catalogue index supplies.
 */
export interface WebAddress {
  /** The URL as the URL parser writes it, which the link opens. */
  readonly href: string;
  readonly [checked]: true;
}

/**
 * The checked web address of `value`, or `undefined` when `value` is not an
 * absolute `http:` or `https:` URL with a host and without user info. The
 * check reads `value` with the URL parser that the browser uses for the link,
 * which rejects an `http:` or `https:` URL without a host.
 */
export function webAddress(value: string): WebAddress | undefined {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
  if (url.username !== "" || url.password !== "") return undefined;
  return { href: url.href, [checked]: true };
}

export function ExternalLink({
  address,
  children,
}: {
  /**
   * The checked web address that the link opens in a new tab. A static
   * depiction leaves it out.
   */
  address?: WebAddress | undefined;
  /** The link's words, such as `Open in Storybook`. */
  children: ReactNode;
}) {
  const content = (
    <>
      {children}
      <CanvasIcon name="external" size={12} />
      <span className="mbk-external-link-note mbk-reset">{NEW_TAB_NOTE}</span>
    </>
  );
  if (address === undefined)
    return <a className="mbk-external-link mbk-reset">{content}</a>;
  return (
    <a
      className="mbk-external-link mbk-reset"
      href={address.href}
      rel="noreferrer"
      target="_blank"
    >
      {content}
    </a>
  );
}
