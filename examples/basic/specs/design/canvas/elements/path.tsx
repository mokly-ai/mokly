import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import type { CanvasElement } from "../parts/elements.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { ElementSelection } from "../parts/selection.js";

import { elementDesignMetadata } from "./parts/metadata.js";
import { WELCOME_ELEMENTS, type WelcomeElementId } from "./parts/records.js";
import { WelcomeElementStage } from "./parts/stage.js";

/**
 * One step of the keyboard path in Welcome's Toolbar on Mobile · Light: the
 * canvas draws the selected element, and Inspect opens at the Selection
 * section, whose owner chip and path steps move up and whose children move
 * down. On a phone, the expanded sheet holds the same section.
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
      expanded
      overlay={<ElementSelection element={element} />}
      panel={
        <WelcomeInspect
          design={element.page}
          element={element}
          initial="selection"
        />
      }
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
    "The Toolbar's top element, which the Elements row of the selected Toolbar selects: Inspect's owner chip moves up to the Toolbar, and each child moves down. On a phone, the expanded sheet holds the same section.",
  ...artboardStates(
    { state: "toolbar", title: "Toolbar · section", ...step("toolbar") },
    [
      {
        colorSchemes: elementDesignMetadata.colorSchemes,
        description:
          "One step down: the Toolbar's row of Actions. Its path step moves back up, and each child is a nested Action, which selects that component.",
        ...step("actions"),
        slug: "actions",
        title: "Toolbar · actions",
      },
    ],
  ),
  slug: "path",
  rationale:
    "The owner chip, the path and the children are buttons, so a keyboard reader moves up and down from a selected component without a pointer, as the component tree already allows for components.",
  title: "Keyboard path",
});
