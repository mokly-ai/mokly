import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { WELCOME_INSTANCES } from "../parts/instance_records.js";
import { StageSelection } from "../parts/selection.js";

import { elementDesignMetadata } from "./parts/metadata.js";
import { WelcomeElementStage } from "./parts/stage.js";

/**
 * Welcome's Toolbar selected on a Mobile · Light frame that gives no element
 * details: a click inside it selects the component, as before. The Layers
 * tree lists the frame's component rows alone, nested as they nest on the
 * page, under the line that says element details are not available for this
 * frame, and the Selection section says the same under its head. On a phone,
 * the expanded sheet holds the same tree and section.
 */
function Unavailable({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <WelcomeElementStage
      design={CANVAS_PAGES.elementUnavailable}
      expanded
      overlay={<StageSelection instance={WELCOME_INSTANCES.toolbar} />}
      panel={
        <WelcomeInspect
          design={CANVAS_PAGES.elementUnavailable}
          initial="selection"
          selected="toolbar"
          unavailable
        />
      }
      sheet="panel"
      viewport={viewport}
    />
  );
}

export const elementUnavailableScreen = defineScreen({
  ...elementDesignMetadata,
  description:
    "A frame that gives no element details: a click inside the selected Toolbar keeps the component selected. The Layers tree lists component rows alone under the line that says element details are not available for this frame, and the Selection section says the same under its head. The component's props, size, box model, and source stay. On a phone, the expanded sheet holds the same tree and section.",
  ...artboards({
    desktop: <Unavailable viewport="desktop" />,
    mobile: <Unavailable viewport="mobile" />,
  }),
  slug: "unavailable",
  rationale:
    "Component inspection keeps working where element details are missing, so a reader still sees the component, and one short line explains why no element is selected.",
  title: "Element details unavailable",
});
