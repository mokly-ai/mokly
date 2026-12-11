import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";
import { MockLink } from "@mokly/mokly";

import { Icon } from "./icons";
import { Brand } from "./navigation";

/** A link that leaves the page for where the reader came from. */
export interface PageLink {
  to: string;
  label: string;
}

/** The ink link with the back glyph that a page's bar holds. */
function BackLink({ link }: { link: PageLink }) {
  return (
    <MockLink className="fo-page-back" to={link.to}>
      <Icon name="back" size={16} />
      <span>{link.label}</span>
    </MockLink>
  );
}

/**
 * The Full page composition: a section of the product that is a page of its
 * own, outside the viewer, such as the operator section.
 *
 * On a pointer viewport it is a 48px top bar across the window, with the
 * wordmark, the section's name and, at the end, the link back to the product;
 * beneath it, the section's rail on the left and the content beside it, which
 * takes the rest of the window up to the product content width. On a phone it
 * is one column under a 48px bar that holds the way back and the wordmark, and
 * the rail's places are rows of the section's first page.
 *
 * The content is centred in the space beside the rail, up to 1200px wide, so
 * tables and charts take the window's width without long lines on a wide
 * screen. The rail holds the section's navigation and, at its foot, who is
 * signed in.
 *
 * The page owns the document's skip link and its `main` landmark. With a
 * `title`, it draws the page's one `h1` and an optional muted line beneath
 * it; without one, the content draws its own header with the `h1`, as a
 * record's page does. The bar and the rail stay outside `main`.
 */
export function FullPage({
  viewport,
  screen,
  section,
  home,
  back,
  rail,
  railFoot,
  title,
  lede,
  children,
}: {
  viewport: Viewport;
  /** The catalogue entry this drawing is. */
  screen: string;
  /** The section's name, beside the wordmark on a pointer viewport. */
  section: string;
  /** The way back to the product, at the end of the bar. */
  home: PageLink;
  /** Where a phone's bar goes back to; the section's first page uses `home`. */
  back?: PageLink;
  /** The section's navigation, a `nav` landmark the caller names. */
  rail: ReactNode;
  /** What the rail's foot holds, such as who is signed in. */
  railFoot?: ReactNode;
  /** The page's heading; leave it out where the content draws its own. */
  title?: string;
  /** A muted line under the title. */
  lede?: ReactNode;
  children: ReactNode;
}) {
  const content = (
    <main id="main" className="fo-page-main">
      <div className="fo-page-content">
        {title === undefined ? null : (
          <header className="fo-page-head">
            <h1 className="fo-page-title">{title}</h1>
            {lede === undefined ? null : (
              <div className="fo-page-lede">{lede}</div>
            )}
          </header>
        )}
        {children}
      </div>
    </main>
  );
  return (
    <div className="folio-root fo-page" data-mkc-screen={screen}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {viewport === "desktop" ? (
        <>
          <header className="fo-page-bar">
            <span className="fo-page-identity">
              <Brand />
              <span className="fo-page-section">{section}</span>
            </span>
            <BackLink link={home} />
          </header>
          <div className="fo-page-frame">
            <div className="fo-page-rail">
              <div className="fo-page-rail-inner">
                {rail}
                {railFoot === undefined ? null : (
                  <div className="fo-page-rail-foot">{railFoot}</div>
                )}
              </div>
            </div>
            {content}
          </div>
        </>
      ) : (
        <>
          <header className="fo-page-bar">
            <BackLink link={back ?? home} />
            <Brand />
          </header>
          {content}
        </>
      )}
    </div>
  );
}
