import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { COMPONENT_NAVIGATION } from "../../parts/component_nav_data.js";
import { DETAILS_VIEW, detailsFrames } from "../parts/changes_sketches.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { actionSetFrames } from "../parts/set_sketches.js";
import { VariantSetArtboard } from "../parts/set_stage.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS, SET_FITS } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import { EVIDENCE_ENTRIES, quietAll, stylesAll } from "./parts/branches.js";
import { EVIDENCE_PAGES as E } from "./parts/destinations.js";
import { ExcludedOnlyBrowse } from "./parts/inspect.js";
import { ActionExcludedBrowse } from "./parts/inspect_entries.js";
import { evidenceState } from "./parts/metadata.js";

/**
 * Details on the branch of Changed styles, opened from All: it links only
 * the stylesheet whose changed styles apply nowhere on it, so it stays out of
 * Changes and names no status, its Browse has no Changes section, and no
 * change stepper shows. On a phone, the panel sheet is open at its expanded
 * height.
 */
function ExcludedOnly({ viewport }: { viewport: ArtboardViewport }) {
  const entry = EVIDENCE_ENTRIES.details;
  return (
    <CanvasShell
      catalogue={stylesAll("details")}
      compactZoom={FITS.phone}
      design={E.evidenceUnchanged}
      entry={entry}
      expanded
      panel={<ExcludedOnlyBrowse />}
      sheet="panel"
      tab="browse"
      viewport={viewport}
      zoom={FITS.welcome}
    >
      <CanvasStage
        entry={entry}
        frames={detailsFrames({ inert: true })}
        view={DETAILS_VIEW}
        zoom={FITS.welcome}
      />
    </CanvasShell>
  );
}

/**
 * The unmodified Action as its variant set, its own example and its saved
 * variants, on the branch that changed its own stylesheet, opened from All:
 * its Browse has no Changes section. On a phone, the whole set shows under
 * the open panel sheet.
 */
function ActionExcluded({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <VariantSetArtboard
      catalogue={quietAll(COMPONENT_NAVIGATION.action.id)}
      design={E.evidenceUnchangedAction}
      entry={CANVAS_ENTRIES.action}
      expanded
      fit={SET_FITS.action}
      frames={actionSetFrames()}
      panel={<ActionExcludedBrowse />}
      sheet="panel"
      tab="browse"
      viewport={viewport}
    />
  );
}

export const canvasEvidenceUnchangedScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Details on the branch of Changed styles, which changed generated/excluded.css. Details links only that stylesheet, and none of its changed styles apply to Details, so Details stays out of Changes, and offers no comparison. Its Browse has no Changes section, and no change stepper shows.",
  ...artboardStates(
    {
      state: "details",
      title: "Excluded styles only",
      desktop: <ExcludedOnly viewport="desktop" />,
      mobile: <ExcludedOnly viewport="mobile" />,
    },
    [
      evidenceState(
        "action",
        "Component with excluded styles",
        "The unmodified Action, opened from All on a branch that changed only styles/actions.css, none of whose changed styles apply to the Action, so Changes lists nothing. Its Browse has no Changes section, and no change stepper shows.",
        (viewport) => <ActionExcluded viewport={viewport} />,
      ),
    ],
  ),
  slug: "unchanged",
  title: "Outside Changes",
});
