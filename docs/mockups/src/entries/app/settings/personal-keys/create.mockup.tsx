import { defineScreen } from "@mokly/mokly";

import {
  SettingsPersonalKeysCreateProjectsScreen,
  SettingsPersonalKeysCreateScreen,
  SettingsPersonalKeysRevealScreen,
} from "../../../../screens/product/settings/personal-keys-create";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsPersonalKeysCreateScreen,
  projects: SettingsPersonalKeysCreateProjectsScreen,
  reveal: SettingsPersonalKeysRevealScreen,
};

export default defineScreen({
  title: "Create a personal key",
  description:
    "Create a personal key — the modal the pane opens: the key's name, Expires with 90 days chosen from 30, 90 or 365 days or Never, Project access, a multi-select that an empty field leaves at every project, and one choice for each area. API keys offers Read only, because a key never makes keys. The form starts with what the Mokly CLI asks for. Its write, its refused name and its refused copy draw as the project key's do. Static controls depict the documented action; no live writes occur.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "projects", "reveal"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "projects",
      title: "Create a personal key · Chosen projects",
      description:
        "Create a personal key — the key limited to Mokly Site: the project stands as a chip in Project access, with its own remove control. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "projects"],
      props: { state: "projects" },
    },
    {
      slug: "reveal",
      title: "Create a personal key · Save your key",
      description:
        "Create a personal key — the one render of the secret, and the only chance to take it. Only its own Done closes it. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "reveal"],
      props: { state: "reveal" },
    },
  ],
});
