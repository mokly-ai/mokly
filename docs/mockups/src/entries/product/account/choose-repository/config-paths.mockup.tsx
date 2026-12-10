import { defineScreen } from "@mokly/mokly";

import {
  ChooseRepositoryConfigPathsLoadingScreen,
  ChooseRepositoryConfigPathsPickedScreen,
  ChooseRepositoryConfigPathsScreen,
} from "../../../../screens/product/account/choose-repository-screen";

/** The named screen component that each state draws. */
const screens = {
  default: ChooseRepositoryConfigPathsScreen,
  loading: ChooseRepositoryConfigPathsLoadingScreen,
  picked: ChooseRepositoryConfigPathsPickedScreen,
};

export default defineScreen({
  title: "Choose repository · Several config paths",
  description:
    "The chosen repository holds several configurations: Config path holds the shallowest, and the row beneath it offers every path found, the one in the field pressed. A press on another puts it in the field and moves the pressed state to it. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/product-accounts-and-roles.md",
    "docs/protocol/cloud/platform-model.md",
  ],
  tags: ["product", "folio", "account", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "loading", "picked"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "loading",
      title: "Choose repository · Finding config files",
      description:
        "The chosen repository's configurations being read: Config path holds mokly.config.json and stays editable, with a spinner at its end that screen readers hear as Finding config files, and Create project waits disabled until the read answers. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "picked",
      title: "Choose repository · Another config path picked",
      description:
        "The reader pressed another path found: it is in the field and pressed, and the row keeps every path in its place, so the pressed control keeps focus. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "default"],
      props: { state: "picked" },
    },
  ],
});
