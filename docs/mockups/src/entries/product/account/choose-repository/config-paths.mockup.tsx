import { defineScreen } from "@mokly/mokly";

import {
  ChooseRepositoryConfigPathsCustomScreen,
  ChooseRepositoryConfigPathsLoadingScreen,
  ChooseRepositoryConfigPathsNoneScreen,
  ChooseRepositoryConfigPathsPickedScreen,
  ChooseRepositoryConfigPathsScreen,
} from "../../../../screens/product/account/choose-repository-screen";

/** The named screen component that each state draws. */
const screens = {
  default: ChooseRepositoryConfigPathsScreen,
  loading: ChooseRepositoryConfigPathsLoadingScreen,
  picked: ChooseRepositoryConfigPathsPickedScreen,
  custom: ChooseRepositoryConfigPathsCustomScreen,
  none: ChooseRepositoryConfigPathsNoneScreen,
};

export default defineScreen({
  title: "Choose repository · Several config paths",
  description:
    "The chosen repository holds several configurations: the Config path select holds the shallowest, and lists every path found in the order of the read, then Custom path. Static controls depict the documented action; no live writes occur.",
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
    properties: {
      state: { enum: ["default", "loading", "picked", "custom", "none"] },
    },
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
        "The chosen repository's configurations being read: the Config path select holds Finding config files in its waiting form, and Create project waits disabled until the read answers. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "picked",
      title: "Choose repository · Another config path picked",
      description:
        "The reader chose another path found: the Config path select holds it. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "default"],
      props: { state: "picked" },
    },
    {
      slug: "custom",
      title: "Choose repository · Custom config path",
      description:
        "The reader chose Custom path: a Custom path field beneath the select holds the path the select held, for the reader to change. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "default"],
      props: { state: "custom" },
    },
    {
      slug: "none",
      title: "Choose repository · No config path found",
      description:
        "The chosen repository holds no configuration: the select holds Custom path, and the Custom path field beneath it holds mokly.config.json. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "account", "empty"],
      props: { state: "none" },
    },
  ],
});
