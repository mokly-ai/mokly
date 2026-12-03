import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import {
  WELCOME_INSTANCES,
  type WelcomeInstanceId,
} from "../parts/instance_records.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { selectionOverlays } from "../parts/selection.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

/** The View details Action, which this state keeps selected. */
const SELECTED: WelcomeInstanceId = "details";

/**
 * The selection of View details, with Inspect's Usage section unfolded below
 * the Selection section, and the Layers tree above them with the selection's
 * row marked. On a phone, the Inspect sheet is expanded over the frame, with
 * the tree at its top and the same sections below it.
 */
function Sections({ viewport }: { viewport: ArtboardViewport }) {
  const entry = CANVAS_ENTRIES.welcome;
  const instance = WELCOME_INSTANCES[SELECTED];
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "welcome" }}
      compactZoom={FITS.phone}
      design={CANVAS_PAGES.sections}
      entry={entry}
      expanded
      panel={
        <WelcomeInspect
          design={CANVAS_PAGES.sections}
          initial="selection"
          open={["usage"]}
          selected={SELECTED}
        />
      }
      sheet="panel"
      tab="inspect"
      viewport={viewport}
      zoom={100}
    >
      <CanvasStage
        entry={entry}
        frames={welcomeFrames()}
        overlays={selectionOverlays(instance)}
        pan="end"
        selected={instance.frame.id}
        view={WELCOME_VIEW}
        zoom={100}
      />
    </CanvasShell>
  );
}

export const canvasSectionsScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Inspect with Usage unfolded below the selected View details: Welcome's consumers, which a screen has none of. The Layers tree above the details keeps the selection's row, and each instance's row opens its selection. On a phone, the expanded Inspect sheet holds the tree at its top and the same sections below it.",
  ...artboards({
    desktop: <Sections viewport="desktop" />,
    mobile: <Sections viewport="mobile" />,
  }),
  slug: "sections",
  rationale:
    "Usage is a section of Inspect below the selection, so one right panel holds every part of the inspector: the layers, the selection, the props, and the usage.",
  title: "Usage",
});
