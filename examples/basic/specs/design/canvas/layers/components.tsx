import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { WelcomeElementStage } from "../elements/parts/stage.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { WELCOME_INSTANCES } from "../parts/instance_records.js";

import { LAYERS_PAGES as L } from "./parts/destinations.js";
import { layersMetadata } from "./parts/metadata.js";

/**
 * The Toolbar's first Action selected on a Mobile · Light frame that gives
 * no element details: the Layers tree lists component rows alone, each under
 * the component that holds it on the page, so the Toolbar's row opens around
 * the selected Action's row. The tree's head and the Selection section each
 * say that element details are not available for this frame. On a phone,
 * the Inspect sheet at its first height holds the same tree and section, and
 * the canvas pans the selected Action and its tags above the sheet.
 */
function Components({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <WelcomeElementStage
      design={L.layersComponents}
      panel={
        <WelcomeInspect
          design={L.layersComponents}
          initial="selection"
          selected="primary"
          elementDetails="unavailable"
        />
      }
      selection={{ instance: WELCOME_INSTANCES.primary }}
      sheet="panel"
      viewport={viewport}
    />
  );
}

export const layersComponentsScreen = defineScreen({
  ...layersMetadata,
  description:
    "A frame that gives no element details, with the Toolbar's first Action selected: the Layers tree lists component rows alone, each under the component that holds it on the page, as the usage ranges nest, so the Toolbar's row opens around the selected Action's row. The tree's head and the Selection section each say that element details are not available for this frame. On a phone, the Inspect sheet at its first height holds the same tree and section, and the canvas pans the selected Action and its tags above the sheet.",
  ...artboards({
    desktop: <Components viewport="desktop" />,
    mobile: <Components viewport="mobile" />,
  }),
  slug: "components",
  rationale:
    "The usage records still nest the components where element details are missing, so the tree keeps its shape for components, and one line says why no element rows show.",
  title: "No element details",
});
