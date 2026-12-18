import { defineComponent } from "@mokly/mokly";

import { libraryMetadata } from "../metadata.js";
import {
  enumOptions,
  keyChord,
  keyPlatform,
  type LibraryProps,
} from "../schemas.js";

import { KeyCapView } from "./key-cap.view.js";

const propSchema = {
  type: "object",
  additionalProperties: false,
  required: ["keys", "platform"],
  properties: { keys: keyChord, platform: keyPlatform },
} as const;
export type KeyCapProps = LibraryProps<typeof propSchema>;

/** A single letter, the first variant, whose values the own props hold. */
const letter = { keys: ["N"], platform: "apple" } as const;

export const keyCap = defineComponent({
  ...libraryMetadata(
    "controls",
    "key-cap",
    "Key cap",
    "One chord of a key, one cap for each key: ⌘, ⌃ and ⇧ on Apple platforms, and Ctrl and Shift on the others.",
  ),
  propSchema,
  props: letter,
  controls: {
    platform: {
      kind: "select",
      label: "Platform",
      options: enumOptions(keyPlatform),
    },
  },
  render: KeyCapView,
  variants: [
    { slug: "letter", title: "Letter", props: letter },
    {
      slug: "shift",
      title: "With Shift",
      props: { keys: ["shift", "N"], platform: "apple" },
    },
    {
      slug: "shift-other",
      title: "With Shift, other platforms",
      props: { keys: ["shift", "N"], platform: "other" },
    },
    {
      slug: "command",
      title: "With ⌘",
      props: { keys: ["mod", "K"], platform: "apple" },
    },
    {
      slug: "control",
      title: "With Ctrl",
      props: { keys: ["mod", "K"], platform: "other" },
    },
    {
      slug: "named",
      title: "Named key",
      props: { keys: ["Esc"], platform: "apple" },
    },
  ],
});
