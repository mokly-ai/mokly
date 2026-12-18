import { defineComponent } from "@mokly/mokly";

import { libraryMetadata } from "../metadata.js";
import {
  enumOptions,
  keyChord,
  keyPlatform,
  text,
  type LibraryProps,
} from "../schemas.js";

import { KeyTooltipView } from "./key-tooltip.view.js";

const side = { enum: ["above", "below"] } as const;
const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["label", "keys", "platform", "side"],
  properties: { label: text, keys: keyChord, platform: keyPlatform, side },
} as const;
export type KeyTooltipProps = LibraryProps<typeof propSchema>;

/** Zoom in's hint above the zoom pill, the first variant. */
const zoomIn = {
  label: "Zoom in",
  keys: ["+"],
  platform: "apple",
  side: "above",
} as const;

export const keyTooltip = defineComponent({
  ...libraryMetadata(
    "controls",
    "key-tooltip",
    "Key tooltip",
    "The tooltip of a control that has a key: the control's name and its key.",
  ),
  propSchema,
  props: zoomIn,
  controls: {
    label: { kind: "text", label: "Label" },
    platform: {
      kind: "select",
      label: "Platform",
      options: enumOptions(keyPlatform),
    },
    side: { kind: "select", label: "Side", options: enumOptions(side) },
  },
  render: KeyTooltipView,
  variants: [
    { slug: "zoom-in", title: "Zoom in", props: zoomIn },
    {
      slug: "fit",
      title: "Fit",
      props: { ...zoomIn, label: "Fit", keys: ["shift", "1"] },
    },
    {
      slug: "fit-other",
      title: "Fit, other platforms",
      props: {
        ...zoomIn,
        label: "Fit",
        keys: ["shift", "1"],
        platform: "other",
      },
    },
    {
      slug: "tab",
      title: "Tab",
      props: { ...zoomIn, label: "Inspect", keys: ["I"], side: "below" },
    },
  ],
});
