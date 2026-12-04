import type { ReactNode } from "react";

import type { ArtboardViewport } from "../../../parts/artboards.js";
import type { CatalogueView } from "../../parts/catalogue.js";
import type { CanvasFrameSpec } from "../../parts/frames.js";
import { VariantSetArtboard } from "../../parts/set_stage.js";
import type { SheetPan } from "../../parts/sheet_pan.js";

import type { MenuStory } from "./branch.js";
import type { StoryDestination } from "./destinations.js";
import { MENU_FITS } from "./sketches.js";

/**
 * A story of the Menu on one tab: the Menu's variant set, with the story's
 * frame selected where the state selects one, and the tab's body. The Story
 * and Storybook rows of Details, at the head of Browse, are the point of
 * every story state, so each story state shows Browse, and a phone opens the
 * panel sheet over the stage, where they show. The failed story also shows
 * Inspect, which its Changes tab opens, in the same open sheet.
 */
export function StoryArtboard({
  catalogue,
  design,
  frame,
  frames,
  panel,
  sheetPan,
  story,
  tab,
  viewport,
}: {
  catalogue: CatalogueView;
  design: StoryDestination;
  /** The selected frame; none on the Menu's own page. */
  frame?: CanvasFrameSpec | undefined;
  frames: readonly CanvasFrameSpec[];
  /** The body of the right panel's selected tab. */
  panel: ReactNode;
  /** How the canvas pans otherwise than by default, on a phone. */
  sheetPan?: SheetPan | undefined;
  story: MenuStory;
  /** The right panel's selected tab. */
  tab: "browse" | "inspect";
  viewport: ArtboardViewport;
}) {
  return (
    <VariantSetArtboard
      catalogue={catalogue}
      design={design}
      entry={story.entry}
      fit={MENU_FITS.set}
      frames={frames}
      panel={panel}
      selection={frame === undefined ? undefined : { frame }}
      sheet="panel"
      sheetPan={sheetPan}
      tab={tab}
      viewport={viewport}
    />
  );
}
