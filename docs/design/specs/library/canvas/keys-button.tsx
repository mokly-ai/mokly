import { defineComponent } from "@mokly/mokly";

import { CANVAS_PAGES } from "../../canvas/parts/destinations.js";
import { libraryMetadata } from "../metadata.js";
import {
  destination,
  enumOptions,
  flag,
  type LibraryProps,
} from "../schemas.js";

import { KeysButtonView } from "./keys-button.view.js";

const presentation = { enum: ["pill", "dock"] } as const;
const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["presentation"],
  properties: {
    presentation,
    destination,
    /** The pointer's hover, which shows the button's tooltip. */
    hint: flag,
  },
} as const;
export type KeysButtonProps = LibraryProps<typeof propSchema>;

/** The button beside the zoom pill, the first variant. */
const pill = {
  presentation: "pill",
  destination: CANVAS_PAGES.keySheet,
} as const;

export const keysButton = defineComponent({
  ...libraryMetadata(
    "canvas",
    "keys-button",
    "Keyboard shortcuts button",
    "The button that opens the key sheet: beside the zoom pill, or in the dock of a narrow window.",
  ),
  propSchema,
  props: pill,
  controls: {
    presentation: {
      kind: "select",
      label: "Presentation",
      options: enumOptions(presentation),
    },
    hint: { kind: "boolean", label: "Hover" },
  },
  render: KeysButtonView,
  variants: [
    { slug: "pill", title: "Beside the zoom pill", props: pill },
    {
      slug: "dock",
      title: "In the dock",
      props: { ...pill, presentation: "dock" },
    },
  ],
});
