import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { PageBrowse } from "../evidence/parts/inspect_entries.js";
import { handbookFrames } from "../evidence/parts/sketches.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import { BROWSE_PAGES as B } from "./parts/destinations.js";
import { browseMetadata } from "./parts/metadata.js";

/**
 * The Getting started page, unmodified on the canonical branch, as one
 * reading frame. A page has no Inspect, and the branch did not change it,
 * so its panel shows Browse alone, with the page's head. On a phone, the
 * Browse sheet is open, with Browse alone in its strip.
 */
function Page({ viewport }: { viewport: ArtboardViewport }) {
  const entry = CANVAS_ENTRIES.gettingStarted;
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "getting-started" }}
      compactZoom={FITS.document}
      design={B.browsePage}
      entry={entry}
      panel={<PageBrowse entry={entry} />}
      sheet="panel"
      tab="browse"
      viewport={viewport}
      zoom={FITS.document}
    >
      <CanvasStage
        entry={entry}
        frames={handbookFrames()}
        zoom={FITS.document}
      />
    </CanvasShell>
  );
}

export const browsePageScreen = defineScreen({
  ...browseMetadata,
  description:
    "The Getting started page, unmodified on the canonical branch, as one reading frame: its panel shows Browse alone, which holds the page's head, because a page has no Inspect and no change. On a phone, the Browse sheet is open, with Browse alone in its strip.",
  ...artboards({
    desktop: <Page viewport="desktop" />,
    mobile: <Page viewport="mobile" />,
  }),
  slug: "page",
  rationale:
    "A page is read, not inspected, so its panel keeps one tab, and a reader never meets a tab that would show nothing.",
  title: "Browse alone",
});
