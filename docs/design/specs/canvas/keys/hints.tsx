import { defineScreen } from "@mokly/mokly";

import { artboardStates, type ArtboardVariant } from "../../parts/artboards.js";
import type { CanvasDestination } from "../parts/destinations.js";
import type { CanvasHint } from "../parts/keys.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { WelcomeOverview } from "../parts/welcome_overview.js";

import { KEY_PAGES } from "./parts/destinations.js";

/**
 * The overview with the pointer on one control, whose tooltip names its key.
 * A phone shows no tooltip, so its artboard draws the overview alone.
 */
function hintBoards(hint: CanvasHint, design: CanvasDestination) {
  return {
    desktop: <WelcomeOverview design={design} hint={hint} viewport="desktop" />,
    mobile: <WelcomeOverview design={design} viewport="mobile" />,
  };
}

/** Each other hovered control, in the order of the zoom pill and the tabs. */
const HINTS = [
  ["zoom-out", "Zoom out", KEY_PAGES.keyHintsZoomOut],
  ["actual-size", "Zoom to 100%", KEY_PAGES.keyHintsActualSize],
  ["fit", "Fit", KEY_PAGES.keyHintsFit],
  ["keys", "Keyboard shortcuts", KEY_PAGES.keyHintsButton],
  ["browse", "Browse tab", KEY_PAGES.keyHintsBrowse],
  ["inspect", "Inspect tab", KEY_PAGES.keyHintsInspect],
  ["changes", "Changes tab", KEY_PAGES.keyHintsChanges],
] as const satisfies readonly (readonly [
  CanvasHint,
  string,
  CanvasDestination,
])[];

const variants: readonly ArtboardVariant[] = HINTS.map(
  ([hint, title, design]) => ({
    slug: hint === "keys" ? "button" : hint,
    title,
    ...hintBoards(hint, design),
  }),
);

export const canvasKeyHintsScreen = defineScreen({
  ...canvasDesignMetadata,
  relatedDocs: [
    ...canvasDesignMetadata.relatedDocs,
    "docs/protocol/mokly-shell-canvas-stage.md",
  ],
  description:
    "The key hints: the tooltip of each control that has a key names the key after the control's name, on hover and on keyboard focus. The zoom pill, the Keyboard shortcuts button and the right panel's tabs show them. A phone shows no tooltip.",
  ...artboardStates(
    {
      state: "default",
      title: "Zoom in",
      ...hintBoards("zoom-in", KEY_PAGES.keyHints),
    },
    variants,
  ),
  slug: "hints",
  title: "Key hints",
});
