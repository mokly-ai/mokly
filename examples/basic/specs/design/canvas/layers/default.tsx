import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { useShownFrame } from "../parts/inspect_layers.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import { LAYERS_PAGES as L } from "./parts/destinations.js";
import { layersMetadata } from "./parts/metadata.js";

/**
 * Welcome's four frames on Inspect with nothing selected: the Layers tree at
 * the top lists the page of the first shown frame at its default depth, and
 * the details under it hold the Selection hint and the folded Props and
 * Usage. On a phone, the expanded Inspect sheet lists the page of the frame
 * that the compact form shows.
 */
function Default({ viewport }: { viewport: ArtboardViewport }) {
  const entry = CANVAS_ENTRIES.welcome;
  const frames = welcomeFrames();
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "welcome" }}
      compactZoom={FITS.phone}
      design={L.layersDefault}
      entry={entry}
      expanded
      panel={
        <WelcomeInspect
          design={L.layersDefault}
          frame={useShownFrame(frames, viewport)}
        />
      }
      sheet="panel"
      tab="inspect"
      viewport={viewport}
      zoom={FITS.welcome}
    >
      <CanvasStage
        entry={entry}
        frames={frames}
        view={WELCOME_VIEW}
        zoom={FITS.welcome}
      />
    </CanvasShell>
  );
}

export const layersDefaultScreen = defineScreen({
  ...layersMetadata,
  description:
    "Inspect with nothing selected: the Layers tree at the top lists the page of Desktop · Light, the first shown frame, at its default depth. Only the rows that hold a component stand open, so the paths down to Welcome's outermost components show, the View details Action and the Toolbar, and each row opens its selection. The details below hold the Selection hint, Props, and Usage. On a phone, the expanded Inspect sheet lists the page of the shown frame.",
  ...artboards({
    desktop: <Default viewport="desktop" />,
    mobile: <Default viewport="mobile" />,
  }),
  slug: "default",
  rationale:
    "The default depth shows a page's outermost components, as the Components section showed its top instances, and keeps every other element one row away.",
  title: "Default depth",
});
