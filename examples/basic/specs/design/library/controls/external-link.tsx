import { defineComponent } from "@mokly/mokly";

import { libraryMetadata } from "../metadata.js";
import { text, type LibraryProps } from "../schemas.js";

import { ExternalLinkView } from "./external-link.view.js";

const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["label"],
  properties: { label: text },
} as const;
export type ExternalLinkProps = LibraryProps<typeof propSchema>;

/** The Storybook link of a stories entry's Details. */
const storybook = { label: "Open in Storybook" } as const;

export const externalLink = defineComponent({
  ...libraryMetadata(
    "controls",
    "external-link",
    "External link",
    "A link that opens a page outside the catalogue in a new tab.",
  ),
  propSchema,
  props: storybook,
  controls: { label: { kind: "text", label: "Label" } },
  render: ExternalLinkView,
  variants: [{ slug: "storybook", title: "Storybook", props: storybook }],
});
