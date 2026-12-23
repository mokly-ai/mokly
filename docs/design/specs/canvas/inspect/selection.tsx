import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardVariant,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { DetailsControls } from "../parts/instance_controls.js";
import {
  WELCOME_INSTANCES,
  type WelcomeInstanceId,
} from "../parts/instance_records.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { ScreenSelection } from "../parts/selection_stage.js";
import { WELCOME_VIEW, welcomeFrames } from "../parts/sketches.js";

/**
 * Welcome with one of its instances selected on Mobile · Light: the canvas
 * zoomed onto that frame draws the selection, Inspect's Layers tree opens
 * the instance's path and marks its row, and the details open at the
 * Selection section, on its Detail tab. On a phone, the one frame draws the
 * selection, and the pill above the dock names it.
 */
function Selection({
  instance: id,
  viewport,
}: {
  instance: WelcomeInstanceId;
  viewport: ArtboardViewport;
}) {
  const instance = WELCOME_INSTANCES[id];
  return (
    <ScreenSelection
      catalogue={{ filter: "all", activeKey: "welcome" }}
      entry={CANVAS_ENTRIES.welcome}
      frames={welcomeFrames()}
      instance={instance}
      panel={
        <WelcomeInspect
          design={instance.page}
          initial
          otherTab={id === "details" ? CANVAS_PAGES.selectionProps : undefined}
          selected={id}
        />
      }
      view={WELCOME_VIEW}
      viewport={viewport}
    />
  );
}

/**
 * The View details Action on the Props tab: the form that edits the props that
 * Welcome gives it, in place. On a phone, the Inspect sheet is open.
 */
function SelectionProps({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <ScreenSelection
      catalogue={{ filter: "all", activeKey: "welcome" }}
      design={CANVAS_PAGES.selectionProps}
      entry={CANVAS_ENTRIES.welcome}
      frames={welcomeFrames()}
      instance={WELCOME_INSTANCES.details}
      panel={
        <WelcomeInspect
          design={CANVAS_PAGES.selectionProps}
          initial
          instanceProps={<DetailsControls />}
          otherTab={CANVAS_PAGES.sections}
          selected="details"
          tab="props"
        />
      }
      sheet="panel"
      view={WELCOME_VIEW}
      viewport={viewport}
    />
  );
}

/** A saved state that selects another of Welcome's instances. */
function selected(
  id: WelcomeInstanceId,
  title: string,
  description: string,
): ArtboardVariant {
  return {
    colorSchemes: canvasDesignMetadata.colorSchemes,
    description,
    desktop: <Selection instance={id} viewport="desktop" />,
    mobile: <Selection instance={id} viewport="mobile" />,
    slug: id,
    title,
  };
}

export const canvasSelectionScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Welcome's View details Action selected on Mobile · Light: the outline with its handles, the name and size tags, and the padding redline, while Inspect marks its row in the Layers tree and shows the instance's frame, size, box model, and source on Detail, beside the Props tab. On a phone, the pill above the dock names the selection and opens the Inspect sheet.",
  ...artboardStates(
    {
      state: "details",
      title: "Action · details",
      desktop: <Selection instance="details" viewport="desktop" />,
      mobile: <Selection instance="details" viewport="mobile" />,
    },
    [
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "The View details Action on the Props tab: the form that edits the props that Welcome gives it, in place on the page. Its destination has no control, so it reads as code. On a phone, the Inspect sheet is open.",
        desktop: <SelectionProps viewport="desktop" />,
        mobile: <SelectionProps viewport="mobile" />,
        slug: "props",
        title: "Action · details on Props",
      },
      selected(
        "toolbar",
        "Toolbar · toolbar",
        "Welcome's Toolbar selected, with its padding on all four sides.",
      ),
      selected(
        "primary",
        "Action · primary",
        "The Toolbar's first Action selected, an instance nested in the Toolbar, whose row the Layers tree opens.",
      ),
      selected(
        "secondary",
        "Action · secondary",
        "The Toolbar's second Action selected, an instance nested in the Toolbar, whose row the Layers tree opens.",
      ),
    ],
  ),
  slug: "selection",
  title: "Selection",
});
