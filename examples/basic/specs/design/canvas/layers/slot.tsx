import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { WELCOME_ELEMENTS } from "../elements/parts/records.js";
import { WelcomeElementStage } from "../elements/parts/stage.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { ElementPill, ElementSelection } from "../parts/selection.js";

import { LAYERS_PAGES as L } from "./parts/destinations.js";
import { layersMetadata } from "./parts/metadata.js";

/** Welcome's paragraph in the Toolbar's `children` slot. */
const PARAGRAPH = WELCOME_ELEMENTS.paragraph;

/**
 * Welcome's paragraph in the Toolbar's slot selected on Mobile · Light: the
 * Toolbar holds it on the page, so the owner chip and the pill name the
 * Toolbar, and the tree opens the path through the Toolbar's row and the
 * slot's row, which names Welcome as the writer. React slot content has no
 * source line of its own, so the source falls back to the line where
 * Welcome uses the Toolbar. On a phone, the pill above the dock names the
 * paragraph in the Toolbar.
 */
function Slot({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <WelcomeElementStage
      design={L.layersSlot}
      overlay={<ElementSelection element={PARAGRAPH} />}
      panel={
        <WelcomeInspect
          design={L.layersSlot}
          element={PARAGRAPH}
          initial="selection"
        />
      }
      pill={<ElementPill element={PARAGRAPH} />}
      viewport={viewport}
    />
  );
}

export const layersSlotScreen = defineScreen({
  ...layersMetadata,
  description:
    "Welcome's paragraph in the Toolbar's children slot selected on Mobile · Light: the Toolbar holds it on the page, so the owner chip and the pill name the Toolbar, while the slot's row, children · from Welcome, names Welcome as the writer. React slot content has no source line of its own, so the source falls back to the line where Welcome uses the Toolbar. On a phone, the pill above the dock names the paragraph in the Toolbar.",
  ...artboards({
    desktop: <Slot viewport="desktop" />,
    mobile: <Slot viewport="mobile" />,
  }),
  slug: "slot",
  rationale:
    "The holding component names slot content everywhere, so a click, the chip, and the pill agree with what a reader sees on the page, and the slot's row still says which region wrote it.",
  title: "Slot content selected",
});
