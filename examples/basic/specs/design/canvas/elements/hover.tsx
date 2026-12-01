import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { elementName } from "../parts/elements.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { WELCOME_INSTANCES } from "../parts/instance_records.js";
import { HoverOutline, StageSelection } from "../parts/selection.js";

import { elementDesignMetadata } from "./parts/metadata.js";
import { WELCOME_ELEMENTS } from "./parts/records.js";
import { WelcomeElementStage } from "./parts/stage.js";

/** Welcome's Toolbar, which this state keeps selected. */
const TOOLBAR = WELCOME_INSTANCES.toolbar;

/** The element under the pointer, which the next click selects. */
const TARGET = WELCOME_ELEMENTS.button;

/**
 * Welcome's Toolbar selected on Mobile · Light while the pointer rests on its
 * first Action's button: a thin outline and a tag name the element that the
 * next click selects, and the tag opens that selection. A phone has no
 * pointer to rest, so its open sheet shows the Toolbar's Selection section,
 * whose Elements row selects the Toolbar's top element.
 */
function Hover({ viewport }: { viewport: ArtboardViewport }) {
  const desktop = viewport === "desktop";
  return (
    <WelcomeElementStage
      design={CANVAS_PAGES.elementHover}
      expanded
      overlay={
        <>
          <StageSelection instance={TOOLBAR} />
          {desktop ? (
            <HoverOutline
              box={TARGET.box}
              kind="element"
              name={elementName(TARGET)}
              to={TARGET.page}
            />
          ) : null}
        </>
      }
      panel={
        <WelcomeInspect
          design={CANVAS_PAGES.elementHover}
          initial="selection"
          selected="toolbar"
        />
      }
      sheet="panel"
      viewport={viewport}
    />
  );
}

export const elementHoverScreen = defineScreen({
  ...elementDesignMetadata,
  description:
    "Welcome's Toolbar selected, with the pointer on its first Action's button: a thin outline and a tag name the element that the next click selects. Inspect keeps the Toolbar's Selection section, whose Elements row names its top element. On a phone, which has no hover, the open sheet shows that row.",
  ...artboards({
    desktop: <Hover viewport="desktop" />,
    mobile: <Hover viewport="mobile" />,
  }),
  slug: "hover",
  rationale:
    "Hover outlines what the next click selects, so a reader sees in advance whether a click picks a component or an element, and never guesses.",
  title: "Element under the pointer",
});
