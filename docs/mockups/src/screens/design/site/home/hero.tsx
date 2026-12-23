/**
 * The home hero on the canvas: `Design` as a selected text layer with its
 * eight handles, its name tag, its type badge and its size tag, and Maya's
 * cursor on the resize handle; then the lead and the two actions, and the
 * spread of the acme/storefront app. The measurements are the rendered ones
 * of each composition: the heading runs on one line, at 162px on the desktop
 * and at 82px on a phone, where the type badge leaves the layer.
 */

import { SiteActions } from "../parts/actions.js";
import { SiteCursor } from "../parts/people.js";
import { SiteSelection } from "../parts/selection.js";

import { Spread } from "./spread.js";

/** The measurements of the heading layer on each composition. */
const LAYER = {
  desktop: { size: "481 × 156", type: "162" },
  mobile: { size: "242 × 79", type: undefined },
} as const;

/** The hero section, with the spread under its copy. */
export function HomeHero({ viewport }: { viewport: "mobile" | "desktop" }) {
  const layer = LAYER[viewport];
  return (
    <section aria-labelledby="home-title" className="site-hero" id="hero">
      <div className="site-home-hero-inner">
        <div className="site-home-title-layer">
          <h1 id="home-title">Design</h1>
          <SiteSelection
            badge={
              layer.type === undefined ? undefined : (
                <>
                  Geist Semibold <b>{layer.type}</b>
                </>
              )
            }
            className="site-home-title-sel"
            handles="all"
            name="Heading"
            size={layer.size}
          />
          <SiteCursor className="site-home-hero-maya" person="maya" />
        </div>
        <div className="site-home-hero-group">
          <p className="site-hero-lead">
            Move fast in the right direction. Work with your agents to create
            stunning designs, built from your existing code.
          </p>
          <SiteActions secondary="download" />
        </div>
      </div>
      <Spread viewport={viewport} />
    </section>
  );
}
