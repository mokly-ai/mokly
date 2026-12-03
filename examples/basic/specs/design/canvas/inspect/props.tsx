import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { useShownFrame } from "../parts/inspect_layers.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

/**
 * Welcome's four frames with Inspect's Props section unfolded: the controls
 * that edit the screen's own props, below the Layers tree of the shown frame
 * at its default depth, as nothing is selected. On a phone, the Inspect
 * sheet holds the tree and the unfolded section.
 */
function Props({ viewport }: { viewport: ArtboardViewport }) {
  const entry = CANVAS_ENTRIES.welcome;
  const frames = welcomeFrames();
  const shown = useShownFrame(frames, viewport);
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "welcome" }}
      compactZoom={FITS.phone}
      design={CANVAS_PAGES.props}
      entry={entry}
      panel={<WelcomeInspect frame={shown} initial="props" open={["props"]} />}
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

export const canvasPropsScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Inspect with Props unfolded: the form that edits Welcome's own props, here its one prop, Empty workspace, below the Layers tree of the shown frame. On a phone, the Inspect sheet holds the tree and the unfolded section.",
  ...artboards({
    desktop: <Props viewport="desktop" />,
    mobile: <Props viewport="mobile" />,
  }),
  slug: "props",
  rationale:
    "Editing an entry's props stays one click away in Inspect, beside the selection, so a reader can try a state without leaving the canvas.",
  title: "Props",
});
