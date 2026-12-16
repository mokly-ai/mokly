import { defineScreen } from "@mokly/mokly";

import {
  SettingsProjectDeleteEmptyScreen,
  SettingsProjectDeleteErrorScreen,
  SettingsProjectDeleteLoadingScreen,
  SettingsProjectDeleteScreen,
} from "../../../../screens/product/settings/project-delete";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsProjectDeleteScreen,
  empty: SettingsProjectDeleteEmptyScreen,
  loading: SettingsProjectDeleteLoadingScreen,
  error: SettingsProjectDeleteErrorScreen,
};

export default defineScreen({
  title: "Project · Delete project",
  description:
    "Project — the delete question over the pane, with the project's name typed, so Delete project is ready to send. Static controls depict the documented action; no live writes occur.",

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
      state: { enum: ["default", "empty", "loading", "error"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Project · Delete project · Empty",
      description:
        "Project — the delete question as Delete project in the pane opens it: the field is empty and Delete project is disabled. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Project · Delete project · Loading",
      description:
        "Project — the deletion in flight: Delete project is busy with Deleting…, the typed name stays, Keep project waits disabled, and screen readers hear Deleting project. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Project · Delete project · Error",
      description:
        "Project — a refused deletion inside the question: the cause above Try again, the typed name kept. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "error"],
      props: { state: "error" },
    },
  ],
});
