import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { elementName } from "../parts/elements.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import {
  WELCOME_INSTANCES,
  type WelcomeInstanceId,
} from "../parts/instance_records.js";
import { HoverOutline } from "../parts/selection.js";

import { elementDesignMetadata } from "./parts/metadata.js";
import { WELCOME_ELEMENTS } from "./parts/records.js";
import { WelcomeElementStage } from "./parts/stage.js";

/** The first Action's button, where the pointer rests in both states. */
const BUTTON = WELCOME_ELEMENTS.button;

/** The first Action, the innermost component under the pointer. */
const PRIMARY = WELCOME_INSTANCES.primary;

/**
 * Welcome on Mobile · Light while the pointer rests on the first Action's
 * button, the Action being the innermost component under the pointer. With
 * that Action selected, a thin outline and a tag name the button, the
 * element that the next click selects. With the Toolbar selected, the
 * Action is not the selection, so the outline and the tag name the Action,
 * which the next click selects. The tag opens that selection. A phone has
 * no pointer to rest, so its Inspect sheet at its first height shows the
 * selection's row in the Layers tree and its Selection section, and the
 * canvas pans the selection and its tags above the sheet.
 */
function Hover({
  selected,
  viewport,
}: {
  selected: Extract<WelcomeInstanceId, "primary" | "toolbar">;
  viewport: ArtboardViewport;
}) {
  const design =
    selected === "primary"
      ? CANVAS_PAGES.elementHover
      : CANVAS_PAGES.elementHoverNested;
  return (
    <WelcomeElementStage
      design={design}
      overlay={
        viewport === "desktop" ? (
          selected === "primary" ? (
            <HoverOutline
              box={BUTTON.box}
              kind="element"
              name={elementName(BUTTON)}
              to={BUTTON.page}
            />
          ) : (
            <HoverOutline
              box={PRIMARY.box}
              kind="instance"
              name={PRIMARY.component}
              to={PRIMARY.page}
            />
          )
        ) : null
      }
      panel={
        <WelcomeInspect
          design={design}
          initial="selection"
          selected={selected}
        />
      }
      selection={{ instance: WELCOME_INSTANCES[selected] }}
      sheet="panel"
      viewport={viewport}
    />
  );
}

export const elementHoverScreen = defineScreen({
  ...elementDesignMetadata,
  description:
    "The Toolbar's first Action selected, with the pointer on its button: the Action is the innermost component under the pointer and the selection, so a thin outline and a tag name the button, the element that the next click selects. Inspect marks the Action's row in the Layers tree and keeps its Selection section. On a phone, which has no hover, the Inspect sheet at its first height shows the same tree and section, and the canvas pans the selected Action and its tags above the sheet.",
  ...artboardStates(
    {
      state: "element",
      title: "Element under the pointer",
      desktop: <Hover selected="primary" viewport="desktop" />,
      mobile: <Hover selected="primary" viewport="mobile" />,
    },
    [
      {
        colorSchemes: elementDesignMetadata.colorSchemes,
        description:
          "The Toolbar selected, with the pointer on its first Action's button: the innermost component under the pointer is that Action, which is not the selection, so the outline and the tag name the Action, which the next click selects. A click on the Action's button then selects the button. On a phone, the Inspect sheet at its first height shows the Toolbar's row and its Selection section, and the canvas pans the selected Toolbar and its tags above the sheet.",
        desktop: <Hover selected="toolbar" viewport="desktop" />,
        mobile: <Hover selected="toolbar" viewport="mobile" />,
        slug: "nested",
        title: "Nested component under the pointer",
      },
    ],
  ),
  slug: "hover",
  rationale:
    "Hover outlines what the next click selects, so a reader sees in advance whether a click picks a component or an element, and never guesses, also where components nest.",
  title: "Element under the pointer",
});
