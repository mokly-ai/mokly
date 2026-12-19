import { defineScreen } from "@mokly/mokly";

import {
  SettingsProjectBranchBuildsSavingScreen,
  SettingsProjectBuildsSavingScreen,
} from "../../../../screens/product/settings/project-builds-screens";

/** The named screen component that each switch's write draws. */
const screens = {
  automatic: SettingsProjectBuildsSavingScreen,
  branch: SettingsProjectBranchBuildsSavingScreen,
};

export default defineScreen({
  title: "Project · Saving automatic builds",
  description:
    "Project — the Automatic builds switch while its own write runs: the switch shows the value the reader asked for, disabled, with Saving… in its own row beside its label, and screen readers hear Saving automatic builds. Branch builds waits disabled until the write is done. The pane around it keeps its place, because the switch writes without Save. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/viewer-builds.md",
  ],
  tags: ["product", "folio", "settings", "pending"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["write"],
    properties: {
      write: { enum: ["automatic", "branch"] },
    },
  } as const,
  props: { write: "automatic" },
  render: ({ write }, context) => {
    const Screen = screens[write];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "branch",
      title: "Project · Saving branch builds",
      description:
        "Project — the Branch builds switch while its own write runs: the switch shows the value the reader asked for, disabled, with Saving… in its own row beside its label, and screen readers hear Saving branch builds. Automatic builds stays live, because each switch writes on its own. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "pending"],
      props: { write: "branch" },
    },
  ],
});
