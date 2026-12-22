import { defineScreen } from "@mokly/mokly";

import {
  SettingsProjectKeysMemberEmptyScreen,
  SettingsProjectKeysMemberScreen,
} from "../../../../screens/product/settings/project-keys-pane";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsProjectKeysMemberScreen,
  empty: SettingsProjectKeysMemberEmptyScreen,
};

export default defineScreen({
  title: "Project API keys · Member",
  description:
    "Project API keys — read by a member or a reviewer: the same keys with no Create key and no row menus, because only a project admin makes or revokes a key. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/api-keys.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "empty"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Project API keys · Member · Empty",
      description:
        "Project API keys — a project with no key, read by a member or a reviewer: No project API keys yet and who makes one, with no Create key. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "empty"],
      props: { state: "empty" },
    },
  ],
});
