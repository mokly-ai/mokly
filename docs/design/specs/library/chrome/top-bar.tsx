import { defineComponent } from "@mokly/mokly";

import { CANVAS_PAGES } from "../../canvas/parts/destinations.js";
import { libraryMetadata } from "../metadata.js";
import {
  destination,
  flag,
  personColor,
  text,
  type LibraryProps,
} from "../schemas.js";

import { TopBarView } from "./top-bar.view.js";

const propSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    viewport: { enum: ["mobile", "desktop"] },
    appearance: { enum: ["auto", "light", "dark"] },
    appearanceChanged: flag,
    brandDestination: destination,
    host: { enum: ["serve", "cloud"] },
    people: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["key", "name", "color"],
        properties: { key: text, name: text, color: personColor },
      },
    },
  },
} as const;
export type TopBarProps = LibraryProps<typeof propSchema>;

/**
 * The bar over the Canvas overview, whose brand opens the Canvas home. The
 * bar has no search, which the catalogue holds, and no menu: the dock's
 * Catalogue opens the catalogue sheet. `host` names the bar's host: Serve, the npm package's own bar with
 * the appearance selector, by default, or Mokly Cloud, whose controls fill
 * the bar's host slots and which has no appearance selector. `people` are
 * the others who have the project open, whom the cloud's bar shows.
 */
const sample = {
  brandDestination: CANVAS_PAGES.home,
} as const;
export const topBar = defineComponent({
  ...libraryMetadata(
    "chrome",
    "top-bar",
    "Top bar",
    "Branding, the host's controls and appearance.",
  ),
  propSchema,
  props: sample,
  controls: {
    host: {
      kind: "select",
      label: "Host",
      options: [
        { label: "Serve", value: "serve" },
        { label: "Cloud", value: "cloud" },
      ],
    },
    appearance: {
      kind: "select",
      label: "Appearance selector",
      options: [
        { label: "auto", value: "auto" },
        { label: "light", value: "light" },
        { label: "dark", value: "dark" },
      ],
    },
  },
  render: (props, context) => (
    <TopBarView
      {...props}
      appearance={props.appearance ?? context.colorScheme}
      viewport={props.viewport ?? context.viewport}
    />
  ),
  variants: [
    { slug: "default", title: "Default", props: sample },
    {
      slug: "cloud",
      title: "Cloud",
      props: { ...sample, host: "cloud" },
    },
    {
      slug: "auto-appearance",
      title: "Auto appearance",
      props: { ...sample, appearance: "auto" },
    },
  ],
});
