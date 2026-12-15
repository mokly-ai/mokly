import { defineComponent } from "@mokly/mokly";

import { libraryMetadata } from "../metadata.js";
import { enumOptions, type LibraryProps } from "../schemas.js";

import { PointerView } from "./pointer.view.js";

const kind = { enum: ["mouse", "touch"] } as const;
const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["kind"],
  properties: { kind },
} as const;
export type PointerProps = LibraryProps<typeof propSchema>;

/** A mouse's hand, the first variant, whose values the own props hold. */
const mouse = { kind: "mouse" } as const satisfies PointerProps;

export const pointer = defineComponent({
  ...libraryMetadata(
    "canvas",
    "pointer",
    "Pointer",
    "The reader's pointer over a frame, which an artboard draws where its state depends on it: the hand of a mouse with its fingertip on the point, or the ring of a tap on a phone. The viewer draws no pointer of its own.",
  ),
  propSchema,
  props: mouse,
  controls: {
    kind: { kind: "select", label: "Pointer", options: enumOptions(kind) },
  },
  render: PointerView,
  variants: [
    { slug: "mouse", title: "Mouse", props: mouse },
    { slug: "touch", title: "Tap", props: { kind: "touch" } },
  ],
});
