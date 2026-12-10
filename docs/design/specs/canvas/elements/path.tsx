import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import type { CanvasElement } from "../parts/elements.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";

import { elementDesignMetadata } from "./parts/metadata.js";
import { WELCOME_ELEMENTS, type WelcomeElementId } from "./parts/records.js";
import { WelcomeElementStage } from "./parts/stage.js";

/**
 * One step down Welcome's Toolbar on Mobile · Light, by a row of Inspect's
 * Layers tree: the canvas draws the selected element, the tree opens its
 * path and marks its row, with its parent's row above it and its children's
 * rows under it, and the details open at the Selection section, whose owner
 * chip names the Toolbar. On a phone, the Inspect sheet at its first height
 * holds the same tree and section, and the canvas pans the selected element
 * and its tags above the sheet.
 */
function PathStep({
  element,
  viewport,
}: {
  element: CanvasElement;
  viewport: ArtboardViewport;
}) {
  return (
    <WelcomeElementStage
      design={element.page}
      panel={
        <WelcomeInspect
          design={element.page}
          element={element}
          initial="selection"
        />
      }
      selection={{ element }}
      sheet="panel"
      viewport={viewport}
    />
  );
}

/** The artboards of one step, by the element that it selects. */
function step(id: WelcomeElementId) {
  const element = WELCOME_ELEMENTS[id];
  return {
    desktop: <PathStep element={element} viewport="desktop" />,
    mobile: <PathStep element={element} viewport="mobile" />,
  };
}

export const elementPathScreen = defineScreen({
  ...elementDesignMetadata,
  description:
    "The Toolbar's top element, which its row under the Toolbar's row in the Layers tree selects: the tree marks the row, with the rows of its children under it, and the owner chip of the Selection section names the Toolbar. On a phone, the Inspect sheet at its first height holds the same tree and section, and the canvas pans the selected element and its tags above the sheet.",
  ...artboardStates(
    { state: "toolbar", title: "Toolbar · section", ...step("toolbar") },
    [
      {
        colorSchemes: elementDesignMetadata.colorSchemes,
        description:
          "One step down: the Toolbar's row of Actions, whose row stands under the section's row. Each of its child rows is a nested Action, which selects that component. On a phone, the canvas pans the selected element and its tags above the Inspect sheet at its first height.",
        ...step("actions"),
        slug: "actions",
        title: "Toolbar · actions",
      },
    ],
  ),
  slug: "path",
  rationale:
    "The Layers tree is a tree widget, so a keyboard reader moves up and down from a selected component without a pointer, and the owner chip stays the quick way back to the component.",
  title: "Layers path",
});
