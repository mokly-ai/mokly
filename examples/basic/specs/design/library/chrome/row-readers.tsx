import { defineComponent } from "@mokly/mokly";

import { libraryMetadata } from "../metadata.js";
import { personColor, text, type LibraryProps } from "../schemas.js";

import { RowReadersView } from "./row-readers.view.js";

const reader = {
  type: "object",
  additionalProperties: false,
  required: ["name", "initials", "color"],
  properties: { name: text, initials: text, color: personColor },
} as const;

const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["readers"],
  properties: {
    readers: { type: "array", minItems: 1, items: reader },
    limit: { type: "integer", minimum: 1, maximum: 4 },
  },
} as const;
export type RowReadersProps = LibraryProps<typeof propSchema>;

const maya = { name: "Maya Chen", initials: "MC", color: "blue" } as const;
const sam = { name: "Sam", initials: "SA", color: "orange" } as const;

export const rowReaders = defineComponent({
  ...libraryMetadata(
    "chrome",
    "row-readers",
    "Row readers",
    "The people who have a catalogue row's entry open: their avatars at the row's end, and the count of the rest.",
  ),
  propSchema,
  props: { readers: [maya] },
  controls: {
    limit: {
      kind: "number",
      label: "Avatars",
      minimum: 1,
      maximum: 4,
      step: 1,
    },
  },
  render: RowReadersView,
  variants: [
    { slug: "one", title: "One reader", props: { readers: [maya] } },
    { slug: "two", title: "Two readers", props: { readers: [maya, sam] } },
    {
      slug: "overflow",
      title: "More readers than avatars",
      props: {
        readers: [
          maya,
          sam,
          { name: "Tomás Ruiz", initials: "TR", color: "violet" },
          { name: "Priya Shah", initials: "PS", color: "pink" },
          { name: "Noor Haddad", initials: "NH", color: "orange" },
        ],
      },
    },
  ],
});
