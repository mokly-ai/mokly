import { defineScreen } from "@mokly/mokly";

import {
  FirstRunAddRefusedScreen,
  FirstRunNotRepositoryScreen,
  FirstRunUnreadableScreen,
  FirstRunUntrackedPathScreen,
} from "../../../../../../screens/product/viewer/local-first-run-folder-screens";

/** The named screen component that each state draws. */
const screens = {
  default: FirstRunNotRepositoryScreen,
  unreadable: FirstRunUnreadableScreen,
  "add-refused": FirstRunAddRefusedScreen,
  "untracked-path": FirstRunUntrackedPathScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups-mac-app.md",
  "docs/protocol/cloud/desktop-local-start.md",
];

export default defineScreen({
  title: "Local · First run · Folder outside Git",
  description:
    "Add a repository — the chosen folder, an extracted archive in Downloads, is in no Git repository. The panel stands in the place of Add a Mokly configuration, names the folder, and offers Choose another folder. Choose folder on the first run, and Add repository on Repositories and on Projects, reach it.",
  relatedDocs,
  tags: [
    "product",
    "canvas",
    "viewer",
    "mac-app",
    "local",
    "first-run",
    "folder",
    "default",
  ],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "unreadable", "add-refused", "untracked-path"],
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
      slug: "unreadable",
      title: "Local · First run · Folder couldn’t be read",
      description:
        "Add a repository — the app could not read the chosen folder. Try again reads the same folder again, and Choose another folder opens the folder dialog.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "first-run",
        "folder",
        "unreadable",
      ],
      props: { state: "unreadable" },
    },
    {
      slug: "add-refused",
      title: "Local · First run · Add refused",
      description:
        "Add a repository — the app could not save mokly-cloud after Open. The configuration step stays with the chosen configuration, and the cause stands above Open, which adds the repository again. The app's own bridge answered, so no reference shows.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "first-run",
        "folder",
        "add-refused",
      ],
      props: { state: "add-refused" },
    },
    {
      slug: "untracked-path",
      title: "Local · First run · Config path not tracked",
      description:
        "Add a repository — Open sent a Config path that Git does not track in the chosen checkout. The configuration step stays, Config path keeps the typed path and says the cause as its error, and the found row offers the one configuration that the checkout tracks. A press on it, or an edit, removes the error. Open keeps its label and its place.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "first-run",
        "folder",
        "untracked-path",
      ],
      props: { state: "untracked-path" },
    },
  ],
});
