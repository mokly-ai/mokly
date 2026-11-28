/**
 * A link that leaves the catalogue, such as the Storybook link of an entry's
 * Details. It opens its address in a new tab without a referrer, so the
 * reader keeps their place in the catalogue. The external-link icon after its
 * words, and a label that only assistive technology reads, say so. A static
 * depiction leaves out the address: the link is then a picture of itself, an
 * anchor without an address that opens nothing and takes no keyboard focus.
 */

import type { ReactNode } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";

/** What assistive technology reads after the link's words. */
const NEW_TAB_NOTE = " (opens in a new tab)";

export function ExternalLink({
  children,
  href,
}: {
  /** The link's words, such as `Open in Storybook`. */
  children: ReactNode;
  /**
   * The address outside the catalogue that the link opens in a new tab. A
   * static depiction leaves it out.
   */
  href?: string | undefined;
}) {
  const content = (
    <>
      {children}
      <CanvasIcon name="external" size={12} />
      <span className="mbk-external-link-note mbk-reset">{NEW_TAB_NOTE}</span>
    </>
  );
  if (href === undefined)
    return <a className="mbk-external-link mbk-reset">{content}</a>;
  return (
    <a
      className="mbk-external-link mbk-reset"
      href={href}
      rel="noreferrer"
      target="_blank"
    >
      {content}
    </a>
  );
}
