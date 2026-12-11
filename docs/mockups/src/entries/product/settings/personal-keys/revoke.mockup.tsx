import { defineScreen } from "@mokly/mokly";

import { SettingsPersonalKeysMenuScreen } from "../../../../screens/product/settings/personal-keys-pane";
import { SettingsPersonalKeysRevokeScreen } from "../../../../screens/product/settings/personal-keys-revoke";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsPersonalKeysRevokeScreen,
  menu: SettingsPersonalKeysMenuScreen,
};

export default defineScreen({
  title: "Revoke a personal key",
  description:
    "Revoke a personal key — the question asked over the row it belongs to, with what stops when the key ends. Its write draws as the project key's does. Static controls depict the documented action; no live writes occur.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "menu"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "menu",
      title: "Revoke a personal key · Row actions",
      description:
        "Revoke a personal key — the row's own actions, open, with revoking named by what it does. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "menu"],
      props: { state: "menu" },
    },
  ],
});
