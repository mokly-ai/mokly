import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { ElementPill, ElementSelection } from "../parts/selection.js";

import { elementDesignMetadata } from "./parts/metadata.js";
import { WELCOME_ELEMENTS } from "./parts/records.js";
import { WelcomeElementStage } from "./parts/stage.js";

/** The first Action's button in Welcome's Toolbar, which this state selects. */
const ELEMENT = WELCOME_ELEMENTS.button;

/**
 * Welcome with an element of its Toolbar's first Action selected on Mobile ·
 * Light: a click on that Action, which the reader had selected and which is
 * the innermost component under the pointer, chose the element under the
 * pointer, the Action's button. The canvas draws it as an instance, with its
 * tag and first class in the name tag, Inspect's Layers tree opens its path,
 * and the details open at the Selection section. On a phone, the one frame
 * draws the selection, and the pill above the dock names the element.
 */
function Selected({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <WelcomeElementStage
      design={CANVAS_PAGES.elementSelected}
      overlay={<ElementSelection element={ELEMENT} />}
      panel={
        <WelcomeInspect
          design={CANVAS_PAGES.elementSelected}
          element={ELEMENT}
          initial="selection"
        />
      }
      pill={<ElementPill element={ELEMENT} />}
      viewport={viewport}
    />
  );
}

export const elementSelectedScreen = defineScreen({
  ...elementDesignMetadata,
  description:
    "The first Action's button selected inside Welcome's Toolbar on Mobile · Light, after a click inside that Action, which the reader had selected: the outline with its handles, the name tag with the element's tag and first class, the size tag, and the padding redline, while Inspect's Layers tree opens the element's path and its own row, which it marks, and the Selection section shows its tag, classes, size, box model, and the line where its Action is used. On a phone, the pill above the dock names the element.",
  ...artboards({
    desktop: <Selected viewport="desktop" />,
    mobile: <Selected viewport="mobile" />,
  }),
  slug: "selected",
  rationale:
    "A click inside the selected component selects the element under the pointer, so a reader reaches a plain element, such as a button's link, with the same gesture on a mouse and a touch screen, while a first click, and a click on a component nested in the selection, still selects the component.",
  title: "Element selected",
});
