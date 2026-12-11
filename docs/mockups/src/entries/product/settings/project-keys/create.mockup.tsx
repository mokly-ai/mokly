import { defineScreen } from "@mokly/mokly";

import {
  SettingsProjectKeysCopyScreen,
  SettingsProjectKeysCreateErrorScreen,
  SettingsProjectKeysCreateLoadingScreen,
  SettingsProjectKeysCreateScreen,
  SettingsProjectKeysRevealScreen,
} from "../../../../screens/product/settings/project-keys-create";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsProjectKeysCreateScreen,
  loading: SettingsProjectKeysCreateLoadingScreen,
  error: SettingsProjectKeysCreateErrorScreen,
  reveal: SettingsProjectKeysRevealScreen,
  copy: SettingsProjectKeysCopyScreen,
};

export default defineScreen({
  title: "Create a project key",
  description:
    "Create a project key — the modal the pane opens: the key's name, Expires with 90 days chosen from 30, 90 or 365 days or Never, and one choice for each area a project key may reach. Publications offers Publish without Read, and the form starts there, as the key that CI needs. Static controls depict the documented action; no live writes occur.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "loading", "error", "reveal", "copy"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "loading",
      title: "Create a project key · Working",
      description:
        "Create a project key — the write in flight: Create key is busy with Creating…, which refuses a second press, every field keeps its value disabled, and screen readers hear Creating key. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Create a project key · Name refused",
      description:
        "Create a project key — a name the reader can only answer by editing, so the refusal sits on the field, which keeps the name. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "error"],
      props: { state: "error" },
    },
    {
      slug: "reveal",
      title: "Create a project key · Save your key",
      description:
        "Create a project key — the one render of the secret, and the only chance to take it. Only its own Done closes it. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "reveal"],
      props: { state: "reveal" },
    },
    {
      slug: "copy",
      title: "Create a project key · Copy refused",
      description:
        "Create a project key — the reveal in a browser that would not take the secret on the clipboard: the secret stays on screen, Copy key keeps its label and no reference is shown. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "clipboard"],
      props: { state: "copy" },
    },
  ],
});
