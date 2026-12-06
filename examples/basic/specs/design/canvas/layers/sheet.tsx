import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { WelcomeElementStage } from "../elements/parts/stage.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { WELCOME_INSTANCES } from "../parts/instance_records.js";

import { LAYERS_PAGES as L } from "./parts/destinations.js";
import { layersMetadata } from "./parts/metadata.js";

/**
 * The share of Inspect's height where the reader dragged the separator,
 * enough for every open row of the tree.
 */
const DRAGGED = 65;

/**
 * The Toolbar's second Action selected on Mobile · Light, with Inspect split
 * between the Layers tree and the details. On a desktop, the reader dragged
 * the separator down, so the tree shows every open row, and the details
 * scroll under it. On a phone, the Inspect sheet at its first
 * height holds the tree at its top, up to two fifths of the sheet's body,
 * and the details under it, with no separator, and the canvas pans the
 * selected Action and its tags above the sheet.
 */
function Sheet({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <WelcomeElementStage
      design={L.layersSheet}
      panel={
        <WelcomeInspect
          design={L.layersSheet}
          initial="selection"
          selected="secondary"
          share={DRAGGED}
        />
      }
      selection={{ instance: WELCOME_INSTANCES.secondary }}
      sheet="panel"
      viewport={viewport}
    />
  );
}

export const layersSheetScreen = defineScreen({
  ...layersMetadata,
  description:
    "The Toolbar's second Action selected, with Inspect split between the Layers tree and the details. On a desktop, the reader dragged the separator down, so the tree shows every open row, and the details scroll below it. On a phone, the Inspect sheet at its first height holds the tree at its top, up to two fifths of the sheet's body, and the details under it, with no separator, no Layers sheet, and no catalogue tab. The canvas pans the selected Action and its tags above the sheet.",
  ...artboards({
    desktop: <Sheet viewport="desktop" />,
    mobile: <Sheet viewport="mobile" />,
  }),
  slug: "sheet",
  rationale:
    "One panel holds the tree and the details, so a reader keeps the catalogue in view on a desktop and needs no second sheet on a phone, and the separator gives the tree more room when its rows need it.",
  title: "Inspect split",
});
