/**
 * The Browse artboards of the Canvas viewer family: the pointer and a tap on
 * a link, Highlight components on Browse, a variant chosen from Variants, a
 * page that shows Browse alone, and a selection that Browse keeps without
 * drawing it. `../../parts/destinations.ts` spreads them into
 * `CANVAS_PAGES`, so Canvas links reach them. Each key starts with
 * `browse`, so no key of another state kind replaces one.
 */
export const BROWSE_PAGES = {
  browseLink: "viewer-design/canvas/browse/link",
  browseHighlight: "viewer-design/canvas/browse/highlight",
  browseVariant: "viewer-design/canvas/browse/variant",
  browsePage: "viewer-design/canvas/browse/page",
  browseSelection: "viewer-design/canvas/browse/selection",
} as const;

export type BrowseDestination =
  (typeof BROWSE_PAGES)[keyof typeof BROWSE_PAGES];
