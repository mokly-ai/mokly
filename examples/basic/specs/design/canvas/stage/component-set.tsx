import type { ReactNode } from "react";

import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardVariant,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { canvasDesignMetadata } from "../parts/metadata.js";

import { ActionSet, ToolbarSet } from "./parts/sets.js";

/** A saved state of the variant set, with its artboard in each viewport. */
function setState(
  slug: string,
  title: string,
  description: string,
  render: (viewport: ArtboardViewport) => ReactNode,
): ArtboardVariant {
  return {
    colorSchemes: canvasDesignMetadata.colorSchemes,
    description,
    desktop: render("desktop"),
    mobile: render("mobile"),
    slug,
    title,
  };
}

/** The saved states of the Action's set, on Browse and on Inspect. */
const ACTION_STATES = [
  setState(
    "inspect",
    "Inspect",
    "The Action's set on Inspect with nothing selected: the Layers tree lists the page of Action · Light, the set's first frame, Selection holds its hint, Props asks for a variant, and Usage lists the Action's consumers. On a phone, the Inspect sheet is open.",
    (viewport) => <ActionSet tab="inspect" viewport={viewport} />,
  ),
  setState(
    "default",
    "Default chosen",
    "Default chosen in Variants: its Light frame is selected, with its corners and its size, and Variants checks Default. On a phone, its frame of the appearance's scheme is selected, the frame picker shows it, and the Browse sheet is open with Default checked.",
    (viewport) => (
      <ActionSet chosen="default" tab="browse" viewport={viewport} />
    ),
  ),
  setState(
    "disabled",
    "Variant chosen",
    "Disabled chosen in Variants: its Light frame is selected, with its corners and its size, and Variants checks Disabled. On a phone, its frame of the appearance's scheme is selected, Disabled · Light or, in a Dark appearance, Disabled · Dark, the frame picker shows it, and the Browse sheet is open with Disabled checked.",
    (viewport) => (
      <ActionSet chosen="disabled" tab="browse" viewport={viewport} />
    ),
  ),
  setState(
    "disabled-inspect",
    "Variant chosen on Inspect",
    "Disabled's frame selected on Inspect: the Layers tree lists that frame's page, Selection names the frame with its size, its variant, and its scheme, and Props edits the Disabled variant, which the details open scrolled to. On a phone, the Inspect sheet is open at Props.",
    (viewport) => (
      <ActionSet chosen="disabled" tab="inspect" viewport={viewport} />
    ),
  ),
];

/** The saved states of the Toolbar's set, on Browse and on Inspect. */
const TOOLBAR_STATES = [
  setState(
    "toolbar",
    "Toolbar",
    "The Toolbar, a composed component, as its variant set: its own example, which renders without slot content, then Default, which fills the slot, each in Light and Dark, with Highlight components available, because it renders two Actions.",
    (viewport) => <ToolbarSet tab="browse" viewport={viewport} />,
  ),
  setState(
    "toolbar-inspect",
    "Toolbar on Inspect",
    "The Toolbar's set on Inspect with nothing selected: the Layers tree lists the page of Toolbar · Light, the set's first frame, open down to its two Actions, Selection holds its hint, Props asks for a variant, and Usage lists the Toolbar's consumers. On a phone, the Inspect sheet is open.",
    (viewport) => <ToolbarSet tab="inspect" viewport={viewport} />,
  ),
  setState(
    "toolbar-primary",
    "Toolbar's primary Action",
    "The Toolbar's first Action selected on the Toolbar · Light frame, the set's first frame: Inspect's Layers tree lists that frame's page with the Action's row marked, and Props edits the Toolbar's own props.",
    (viewport) => (
      <ToolbarSet selected="primary" tab="inspect" viewport={viewport} />
    ),
  ),
  setState(
    "toolbar-secondary",
    "Toolbar's secondary Action",
    "The Toolbar's second Action selected on the Toolbar · Light frame, the set's first frame: Inspect's Layers tree lists that frame's page with the Action's row marked, and Props edits the Toolbar's own props.",
    (viewport) => (
      <ToolbarSet selected="secondary" tab="inspect" viewport={viewport} />
    ),
  ),
  setState(
    "toolbar-browse",
    "Toolbar's Action on Browse",
    "The Toolbar's first Action stays selected while Browse shows: the canvas draws no selection, and Variants checks the Toolbar itself, the variant of the frame that holds the selection. Inspect returns to the first Action. On a phone, the Browse sheet is open, with no pill above the dock.",
    (viewport) => (
      <ToolbarSet selected="primary" tab="browse" viewport={viewport} />
    ),
  ),
  setState(
    "toolbar-secondary-browse",
    "Toolbar's second Action on Browse",
    "The Toolbar's second Action stays selected while Browse shows: the canvas draws no selection, Variants checks the Toolbar itself, and Inspect returns to the second Action. On a phone, the Browse sheet is open, with no pill above the dock.",
    (viewport) => (
      <ToolbarSet selected="secondary" tab="browse" viewport={viewport} />
    ),
  ),
];

export const canvasComponentSetScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "A component opens as its variant set: a row for its own example, then one row per saved variant, Light beside Dark, inside a dashed outline. Browse names the component, its own example and its variants, and its frames.",
  ...artboardStates(
    {
      state: "action",
      title: "Action",
      desktop: <ActionSet tab="browse" viewport="desktop" />,
      mobile: <ActionSet tab="browse" viewport="mobile" />,
    },
    [...ACTION_STATES, ...TOOLBAR_STATES],
  ),
  slug: "component-set",
  rationale:
    "Props edits one saved variant at a time, so a variant set asks for one: a variant in Browse opens its own page with its Light frame selected, and a click selects any frame.",
  title: "Component set",
});
