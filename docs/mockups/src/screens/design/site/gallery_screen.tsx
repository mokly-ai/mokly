/**
 * The gallery page, one more file in the design tool. The hero sets the
 * two-tone heading beside the lead, as pricing does. The listed projects
 * follow as frames on the canvas, each one link that opens the project,
 * and the page closes with the address that an owner writes to.
 */

import "./styles/shared.js";
import "./styles/gallery.js";

import { SiteLayout } from "./parts/chrome.js";
import { GalleryCards } from "./parts/gallery-cards.js";
import { SiteKicker } from "./parts/labels.js";
import { SITE_SCREENS } from "./parts/links.js";

/** The address that an owner sends a public project's link to. */
const LISTING_ADDRESS = "hello@mokly.ai";

/** The hero: the kicker, the two-tone heading and the lead. */
function GalleryHero() {
  return (
    <section aria-labelledby="gallery-title" className="site-gallery-hero">
      <SiteKicker>Gallery</SiteKicker>
      <h1 className="site-gallery-title" id="gallery-title">
        Made with Mokly. <br />
        <span>Open any project.</span>
      </h1>
      <p className="site-gallery-lead">
        Real projects whose screens live in Git. Each one opens in Mokly, with
        no account.
      </p>
    </section>
  );
}

/** The closing: how an owner asks for a listing. */
function GalleryAdd() {
  return (
    <section aria-labelledby="gallery-add-title" className="site-gallery-add">
      <h2 className="site-gallery-add-title" id="gallery-add-title">
        Add your project.
      </h2>
      <p className="site-gallery-add-text">
        Is your Mokly project public? Send its link to{" "}
        <a className="site-gallery-mail" href={`mailto:${LISTING_ADDRESS}`}>
          {LISTING_ADDRESS}
        </a>
        .
      </p>
    </section>
  );
}

/** The gallery screen, with its composition selected by the viewport. */
export function SiteGalleryScreen({
  viewport,
}: {
  viewport: "mobile" | "desktop";
}) {
  return (
    <SiteLayout active={SITE_SCREENS.gallery} viewport={viewport}>
      <main className="site-gallery" id="main">
        <GalleryHero />
        <GalleryCards />
        <GalleryAdd />
      </main>
    </SiteLayout>
  );
}
