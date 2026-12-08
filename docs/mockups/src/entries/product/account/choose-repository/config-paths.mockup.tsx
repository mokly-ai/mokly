import { defineScreen } from "@mokly/mokly";

import { ChooseRepositoryConfigPathsScreen } from "../../../../screens/product/account/choose-repository-screen";

export default defineScreen({
  title: "Choose repository · Several config paths",
  description:
    "The chosen repository holds several configurations: Config path holds the shallowest, and the line beneath it offers the others, each a control that puts its path in the field. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/product-accounts-and-roles.md",
    "docs/protocol/cloud/platform-model.md",
  ],
  tags: ["product", "folio", "account", "default"],
  render: (_props, { viewport }) => (
    <ChooseRepositoryConfigPathsScreen viewport={viewport} />
  ),
});
