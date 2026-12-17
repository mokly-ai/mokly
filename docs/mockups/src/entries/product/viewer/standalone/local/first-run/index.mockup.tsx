import { defineScreen } from "@mokly/mokly";

import {
  FirstRunAddingScreen,
  FirstRunConfigurationsScreen,
  FirstRunNoConfigurationScreen,
  FirstRunScreen,
  FirstRunSignedInScreen,
} from "../../../../../../screens/product/viewer/local-first-run-screens";

/** The named screen component that each state draws. */
const screens = {
  default: FirstRunScreen,
  adding: FirstRunAddingScreen,
  configurations: FirstRunConfigurationsScreen,
  "no-configuration": FirstRunNoConfigurationScreen,
  "signed-in": FirstRunSignedInScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups-mac-app.md",
  "docs/protocol/cloud/desktop-app.md",
];

export default defineScreen({
  title: "Local · First run",
  description:
    "First run — the Mac app with no repository and no sign-in. Choose folder adds a repository folder, and Sign in opens the approval page in the browser for Mokly's projects.",
  relatedDocs,
  tags: [
    "product",
    "canvas",
    "viewer",
    "mac-app",
    "local",
    "first-run",
    "default",
  ],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: [
          "default",
          "adding",
          "configurations",
          "no-configuration",
          "signed-in",
        ],
      },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "adding",
      title: "Local · First run · Reading",
      description:
        "First run — after the folder pick, the app finds the configurations of mokly-cloud. The Config path field holds the default name with its spinner, and Open waits for the read.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "first-run",
        "adding",
      ],
      props: { state: "adding" },
    },
    {
      slug: "configurations",
      title: "Local · First run · Configurations",
      description:
        "First run — mokly-cloud holds three configurations. The field holds the first, the others are offered beneath it, and Open opens the checkout. Choose another folder opens the folder dialog again.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "first-run",
        "configurations",
      ],
      props: { state: "configurations" },
    },
    {
      slug: "no-configuration",
      title: "Local · First run · No configuration",
      description:
        "First run — the folder holds no Mokly configuration: the panel asks for one, with Try again and Choose another folder.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "first-run",
        "no-configuration",
      ],
      props: { state: "no-configuration" },
    },
    {
      slug: "signed-in",
      title: "Local · First run · Signed in",
      description:
        "First run — the app is signed in to Mokly but has no repository. The window opens on Projects, whose footer adds Add repository beside Create project and Create workspace.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "first-run",
        "signed-in",
      ],
      props: { state: "signed-in" },
    },
  ],
});
