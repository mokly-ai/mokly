import type { ReactNode } from "react";

import { useDocumentTitle } from "../layout/document-title";
import { useCompact } from "../layout/viewport";

import { AppLink } from "./app-link";
import { Brand } from "./brand";
import { Icon } from "./icons";

/** A link that leaves the page for where the reader came from. */
export interface PageLink {
  href: string;
  label: string;
}

/** The ink link with the back glyph that a page's bar holds. */
function PageBack({ link }: { link: PageLink }) {
  return (
    <AppLink className="fo-page-back" href={link.href}>
      <Icon name="back" size={16} />
      <span>{link.label}</span>
    </AppLink>
  );
}

/**
 * The Full page composition, as the catalogue's `full-page.tsx` draws it: a
 * section of the product that is a page of its own, outside the viewer, such
 * as the operator section.
 *
 * On a wide surface it is a 48px top bar across the window, with the
 * wordmark, the section's name and, at the end, the link back to the product;
 * beneath it, the section's rail and the content beside it. On a compact
 * surface it is one column under a bar that holds the way back and the
 * wordmark, and the section's first page lists the rail's places itself.
 *
 * The page owns the document's skip link, its `main` landmark and its one
 * `h1`, the page's title, which heads the content and names the tab. The bar
 * and the rail stay outside `main`.
 */
export function FullPage({
  screen,
  section,
  home,
  back,
  rail,
  title,
  children,
}: {
  /** The `data-mkc-screen` name of the screen the page draws. */
  screen: string;
  /** The section's name, beside the wordmark on a wide surface. */
  section: string;
  /** The way back to the product, at the end of the bar. */
  home: PageLink;
  /** Where a compact bar goes back to; the section's first page uses `home`. */
  back?: PageLink;
  /** The section's navigation, a `nav` landmark the caller names. */
  rail: ReactNode;
  title: string;
  children: ReactNode;
}) {
  const compact = useCompact();
  useDocumentTitle(title);
  const content = (
    <main id="main" className="fo-page-main">
      <div className="fo-page-content">
        <h1 className="fo-page-title">{title}</h1>
        {children}
      </div>
    </main>
  );
  return (
    <div className="folio-root fo-page" data-mkc-screen={screen}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {compact ? (
        <>
          <header className="fo-page-bar">
            <PageBack link={back ?? home} />
            <Brand />
          </header>
          {content}
        </>
      ) : (
        <>
          <header className="fo-page-bar">
            <span className="fo-page-identity">
              <Brand />
              <span className="fo-page-section">{section}</span>
            </span>
            <PageBack link={home} />
          </header>
          <div className="fo-page-frame">
            <div className="fo-page-rail">{rail}</div>
            {content}
          </div>
        </>
      )}
    </div>
  );
}
