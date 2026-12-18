import { defineComponent } from "@mokly/mokly";

import { CANVAS_PAGES } from "../../canvas/parts/destinations.js";
import { libraryMetadata } from "../metadata.js";
import {
  destination,
  enumOptions,
  flag,
  keyPlatform,
  type LibraryProps,
} from "../schemas.js";

import { KeySheetView } from "./key-sheet.view.js";

const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["platform", "singleKeys"],
  properties: {
    platform: keyPlatform,
    /** Whether single-key shortcuts are on, which checks the switch. */
    singleKeys: flag,
    closeDestination: destination,
  },
} as const;
export type KeySheetProps = LibraryProps<typeof propSchema>;

/** The sheet on an Apple platform with every key on, the first variant. */
const apple = {
  platform: "apple",
  singleKeys: true,
  closeDestination: CANVAS_PAGES.overview,
} as const;

export const keySheet = defineComponent({
  ...libraryMetadata(
    "panels",
    "key-sheet",
    "Key sheet",
    "Every key of the shell by group, with the Single-key shortcuts switch.",
  ),
  propSchema,
  props: apple,
  controls: {
    platform: {
      kind: "select",
      label: "Platform",
      options: enumOptions(keyPlatform),
    },
    singleKeys: { kind: "boolean", label: "Single-key shortcuts" },
  },
  render: KeySheetView,
  variants: [
    { slug: "apple", title: "Apple platforms", props: apple },
    {
      slug: "other",
      title: "Other platforms",
      props: { ...apple, platform: "other" },
    },
    {
      slug: "off",
      title: "Single-key shortcuts off",
      props: { ...apple, singleKeys: false },
    },
  ],
});
