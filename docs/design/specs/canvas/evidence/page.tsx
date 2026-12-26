import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import { EVIDENCE_ENTRIES, HANDBOOK_CHANGES } from "./parts/branches.js";
import { PageChanges } from "./parts/changes.js";
import { EVIDENCE_PAGES as E } from "./parts/destinations.js";
import { PageBrowse } from "./parts/inspect_entries.js";
import { handbookFrames } from "./parts/sketches.js";

/**
 * The Getting started page, which the handbook branch changed, as one
 * reading frame, on Browse, with the catalogue in the Changes filter and the
 * page selected. Its Changes section holds the comparison details alone,
 * because a page has no compare modes. On a phone, the panel sheet is open.
 */
function Page({ viewport }: { viewport: ArtboardViewport }) {
  const entry = EVIDENCE_ENTRIES.page;
  return (
    <CanvasShell
      catalogue={HANDBOOK_CHANGES}
      compactZoom={FITS.document}
      design={E.evidencePage}
      entry={entry}
      panel={<PageBrowse changes={<PageChanges />} />}
      sheet="panel"
      tab="browse"
      viewport={viewport}
      zoom={FITS.document}
    >
      <CanvasStage
        entry={entry}
        frames={handbookFrames({ inert: true })}
        zoom={FITS.document}
      />
    </CanvasShell>
  );
}

export const canvasEvidencePageScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "The Getting started page on a branch that changed one .action rule and the page's own stylesheet, so Changes lists the page, the Action, and its three saved variants, and the change stepper reads Change 1 of 5. Below the page's details, its Changes section holds the comparison details and no compare modes. The details, drawn open, name each stylesheet once, in a closed card with the number of its changed styles. Each card opens to the page's outcomes: the styles that also apply outside the changed components, the styles that apply to the page, and a change that can apply anywhere on it.",
  ...artboards({
    desktop: <Page viewport="desktop" />,
    mobile: <Page viewport="mobile" />,
  }),
  slug: "page",
  title: "Changed page",
});
