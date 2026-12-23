/**
 * The gallery hero copy that the site mockup `marketing-site/gallery`
 * draws. The hero renders it, and the gallery page's description repeats
 * the lead, so a change to the hero reaches search results and shared links
 * in the same edit.
 */

/** The gallery hero: the kicker, the two-line heading and the lead. */
export const GALLERY_HERO = {
  heading: "Made with Mokly.",
  headingSecondLine: "Open any project.",
  kicker: "Gallery",
  lead: "Real projects whose screens live in Git. Each one opens in Mokly, with no account.",
} as const;

/** The address that an owner sends a public project's link to. */
export const LISTING_ADDRESS = "hello@mokly.ai";
