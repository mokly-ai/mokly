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
import { CanvasShell } from "../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

/** The View details Action, which this state keeps selected. */
const SELECTED: WelcomeInstanceId = "details";

/**
 * The selection of View details, with Inspect's Layers tree above, where the
 * selection's row is marked, and the Selection section in all the height
 * below it. On a phone, the Inspect sheet stands at its first height, with
 * the tree at its top.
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
      panel={
        <WelcomeInspect
          design={CANVAS_PAGES.sections}
          initial
          otherTab={CANVAS_PAGES.selectionProps}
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
        pan="end"
        selection={{ instance }}
        view={WELCOME_VIEW}
        zoom={100}
      />
    </CanvasShell>
  );
}

export const canvasSectionsScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Inspect's two parts with View details selected: the Layers tree, which keeps the selection's row and whose instance rows open their selections, and Selection, which takes all the height below it. On a phone, the Inspect sheet stands at its first height, with the tree at its top.",
  ...artboards({
    desktop: <Sections viewport="desktop" />,
    mobile: <Sections viewport="mobile" />,
  }),
  slug: "sections",
  title: "Layers and Selection",
});
