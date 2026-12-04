import { defineComponent } from "@mokly/mokly";

import { libraryMetadata } from "../metadata.js";
import {
  enumOptions,
  flag,
  personColor,
  text,
  type LibraryProps,
} from "../schemas.js";

import { CursorView } from "./cursor.view.js";

const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["name", "color"],
  properties: {
    name: text,
    color: personColor,
    agent: flag,
    flip: flag,
  },
} as const;
export type CursorProps = LibraryProps<typeof propSchema>;

export const cursor = defineComponent({
  ...libraryMetadata(
    "canvas",
    "cursor",
    "Cursor",
    "Another person's pointer on a frame: the arrow in their colour, and their name in a tag beside it.",
  ),
  propSchema,
  props: { name: "Maya Chen", color: "blue" },
  controls: {
    name: { kind: "text", label: "Name" },
    color: {
      kind: "select",
      label: "Colour",
      options: enumOptions(propSchema.properties.color),
    },
    agent: { kind: "boolean", label: "Agent" },
    flip: { kind: "boolean", label: "Tag on the left" },
  },
  render: CursorView,
  variants: [
    {
      slug: "person",
      title: "Person",
      props: { name: "Maya Chen", color: "blue" },
    },
    {
      slug: "flipped",
      title: "Tag on the left",
      props: { name: "Priya Shah", color: "fuchsia", flip: true },
    },
    {
      slug: "agent",
      title: "Agent",
      props: { name: "Claude", color: "orange", agent: true },
    },
  ],
});
