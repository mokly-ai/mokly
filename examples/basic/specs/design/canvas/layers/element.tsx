import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { WELCOME_ELEMENTS } from "../elements/parts/records.js";
import { WelcomeElementStage } from "../elements/parts/stage.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { WELCOME_LAYERS } from "../parts/layer_screens.js";
import { ElementPill, HoverOutline } from "../parts/selection.js";

import { LAYERS_PAGES as L } from "./parts/destinations.js";
import { layersMetadata } from "./parts/metadata.js";

/** The View details Action's link, which both states keep selected. */
const LINK = WELCOME_ELEMENTS.link;

/**
 * Welcome's navigation, whose row the pointer rests on in the hover state,
 * at the box of the sketch's menu bar.
 */
const NAV = { x: 20, y: 18, width: 350, height: 28.25 } as const;

/**
 * Welcome's View details link selected on Mobile · Light: the Layers tree
 * opens the path from the page down through the Action's row to the link's
 * row, which it marks. With the pointer on the navigation's row, the row
 * takes the hover fill, and the canvas draws the navigation's hover outline
 * and its tag, which no artboard opens, so it is a picture. On a phone, the
 * pill above the dock names the link, and in the hover state, which a phone
 * cannot show, the Inspect sheet at its first height holds the tree and the
 * Selection section, below the selected link and its tags.
 */
function Element({
  hover,
  viewport,
}: {
  hover: boolean;
  viewport: ArtboardViewport;
}) {
  const desktop = viewport === "desktop";
  const design = hover ? L.layersHover : L.layersElement;
  return (
    <WelcomeElementStage
      design={design}
      overlay={
        hover && desktop ? (
          <HoverOutline box={NAV} kind="element" name="nav" />
        ) : null
      }
      panel={
        <WelcomeInspect
          design={design}
          element={LINK}
          hover={hover && desktop ? WELCOME_LAYERS.nav : undefined}
          initial="selection"
        />
      }
      pill={hover ? undefined : <ElementPill element={LINK} />}
      selection={{ element: LINK }}
      sheet={hover ? "panel" : undefined}
      viewport={viewport}
    />
  );
}

export const layersElementScreen = defineScreen({
  ...layersMetadata,
  description:
    "The View details Action's link selected on Mobile · Light, after a click inside that Action: the Layers tree opens the path from the page down through the Action's row and its wrapper to the link's row, which it marks and opens on the link's text element, and keeps the rest at the default depth. On a phone, the pill above the dock names the link.",
  ...artboardStates(
    {
      state: "element",
      title: "Element selected",
      desktop: <Element hover={false} viewport="desktop" />,
      mobile: <Element hover={false} viewport="mobile" />,
    },
    [
      {
        colorSchemes: layersMetadata.colorSchemes,
        description:
          "The pointer on the navigation's row while the link stays selected: the row takes the hover fill, and the canvas draws the navigation's thin outline and its tag, as a hover on the frame does. On a phone, which has no hover, the Inspect sheet at its first height holds the tree and the Selection section, below the selected link and its tags.",
        desktop: <Element hover viewport="desktop" />,
        mobile: <Element hover viewport="mobile" />,
        slug: "hover",
        title: "Row under the pointer",
      },
    ],
  ),
  slug: "element",
  rationale:
    "A selection made on the canvas opens its path and its own row in the tree, so a reader sees where the element sits and what it holds, and a row under the pointer outlines its part of the page, so a reader finds a row's content before selecting it.",
  title: "Element selected",
});
