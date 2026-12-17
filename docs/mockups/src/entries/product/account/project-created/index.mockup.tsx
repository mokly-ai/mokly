import { defineScreen } from "@mokly/mokly";

import {
  ProjectCreatedEmptyScreen,
  ProjectCreatedErrorScreen,
  ProjectCreatedLoadingScreen,
  ProjectCreatedPrivateScreen,
  ProjectCreatedScreen,
} from "../../../../screens/product/account/project-created-screen";

/** The named screen component that each state draws. */
const screens = {
  default: ProjectCreatedScreen,
  empty: ProjectCreatedEmptyScreen,
  loading: ProjectCreatedLoadingScreen,
  error: ProjectCreatedErrorScreen,
  private: ProjectCreatedPrivateScreen,
};

export default defineScreen({
  title: "Project created",
  description:
    "Project created \u2014 creation scheduled the default branch's first build, so the panel says it is publishing, Open project leads to the viewer where it runs, Set up with an agent shows the setup prompt with the project's config path in its init command and Copy prompt, and the CI setup guide stays the other way. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/product-navigation.md",
    "docs/protocol/cloud/product-accounts-and-roles.md",
    "docs/protocol/cloud/viewer-builds.md",
  ],
  useCasePaths: ["flows/product-onboarding"],
  tags: ["product", "folio", "account", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "empty", "loading", "error", "private"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Project created \u00b7 Empty",
      description:
        "Project created \u2014 a project that publishes with the CLI, with nothing publishing yet: Open project, the one control, leads to the project's viewer, and Publish from CI, the CI setup guide, is the link beneath the body, as on the canonical page. Set up with an agent shows the setup prompt for the default config path, whose init command names no path, with Copy prompt; the page shows no other terminal command. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "empty"],
      useCasePaths: ["flows/product-cli-login"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Project created \u00b7 Loading",
      description:
        "The project and its default branch loading: the title as a bar of its line height, the four facts with their values as bars, Open project disabled, because both answers hold it, Set up with an agent with a bar for each line of the prompt, which waits for the config path, and Copy prompt disabled, and the CI setup guide's link beneath the body, whose address is known. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Project created \u00b7 Error",
      description:
        "Project created \u2014 the project couldn't load: Try again, and no setup prompt, because the read gave no config path. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "error"],
      props: { state: "error" },
    },
    {
      slug: "private",
      title: "Project created \u00b7 Private",
      description:
        "A private project, which the repository step creates on Team: the default branch's first build runs, the Visibility fact reads Private, Open project leads to the viewer where the build runs, and the setup prompt names the project's config path. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "private"],
      useCasePaths: ["flows/product-private-project"],
      props: { state: "private" },
    },
  ],
});
