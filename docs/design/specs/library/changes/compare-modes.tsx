import { defineComponent } from "@mokly/mokly";

import { WELCOME_MODES } from "../../canvas/parts/destinations.js";
import { libraryMetadata } from "../metadata.js";
import {
  destination,
  enumOptions,
  flag,
  type LibraryProps,
} from "../schemas.js";

import { CompareModesView } from "./compare-modes.view.js";

const mode = {
  enum: ["current", "side-by-side", "overlay", "difference", "swipe"],
} as const;
const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["mode", "scrollTogether", "destinations"],
  properties: {
    mode,
    scrollTogether: flag,
    destinations: {
      type: "object",
      additionalProperties: false,
      properties: {
        current: destination,
        "side-by-side": destination,
        overlay: destination,
        difference: destination,
        swipe: destination,
      },
    },
  },
} as const;
export type CompareModesProps = LibraryProps<typeof propSchema>;

/** Welcome in Current, where every mode opens its artboard. */
const welcome = {
  mode: "current",
  scrollTogether: true,
  destinations: WELCOME_MODES,
} as const;

export const compareModes = defineComponent({
  ...libraryMetadata(
    "changes",
    "compare-modes",
    "Compare modes",
    "The compare modes of the Changes section as one row of icons, Scroll together, and Refresh.",
  ),
  propSchema,
  props: welcome,
  controls: {
    mode: {
      kind: "select",
      label: "Mode",
      options: enumOptions(mode),
    },
    scrollTogether: { kind: "boolean", label: "Scroll together" },
  },
  render: CompareModesView,
  variants: [
    { slug: "current", title: "Current", props: welcome },
    {
      slug: "side-by-side",
      title: "Side by side",
      props: {
        ...welcome,
        mode: "side-by-side",
      },
    },
    { slug: "swipe", title: "Swipe", props: { ...welcome, mode: "swipe" } },
  ],
});
