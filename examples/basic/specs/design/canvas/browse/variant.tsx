import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { COMPONENT_NAVIGATION } from "../../parts/component_nav_data.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { ToolbarBrowse } from "../parts/inspect_sets.js";
import { useChosenFrame } from "../parts/picked_frames.js";
import { TOOLBAR_VIEW, toolbarSetFrames } from "../parts/set_sketches.js";
import { VariantSetArtboard } from "../parts/set_stage.js";
import { SET_FITS } from "../parts/sketches.js";

import { BROWSE_PAGES as B } from "./parts/destinations.js";
import { browseMetadata } from "./parts/metadata.js";

/**
 * The Toolbar's variant set on Browse with Default chosen in Variants: its
 * Light frame is selected, and on a phone its frame of the appearance's
 * scheme, which the frame picker shows, and which the canvas pans with its
 * label and its size above the open Browse sheet.
 */
function Variant({ viewport }: { viewport: ArtboardViewport }) {
  const frames = toolbarSetFrames();
  const frame = useChosenFrame(frames, "default", viewport);
  return (
    <VariantSetArtboard
      catalogue={{ filter: "all", activeKey: COMPONENT_NAVIGATION.toolbar.id }}
      design={B.browseVariant}
      entry={CANVAS_ENTRIES.toolbar}
      fit={SET_FITS.toolbar}
      frames={frames}
      panel={<ToolbarBrowse chosen="default" />}
      selection={{ frame }}
      sheet="panel"
      tab="browse"
      view={TOOLBAR_VIEW}
      viewport={viewport}
    />
  );
}

export const browseVariantScreen = defineScreen({
  ...browseMetadata,
  description:
    "The Toolbar's set on Browse with Default chosen in Variants: Default · Light is selected, with its corners and its size, so it is the active frame and the other frames dim, and Variants checks Default, while Highlight components stays available, because the Toolbar renders two Actions. On a phone, Default's frame of the appearance's scheme is selected, the frame picker shows it, and the Browse sheet is open with Default checked. The canvas pans the selected frame, its label, and its size above the sheet.",
  ...artboards({
    desktop: <Variant viewport="desktop" />,
    mobile: <Variant viewport="mobile" />,
  }),
  slug: "variant",
  rationale:
    "Choosing a variant selects its frame and keeps Browse, so a reader compares the variants on the canvas before opening Inspect to edit one.",
  title: "Variant chosen",
});
