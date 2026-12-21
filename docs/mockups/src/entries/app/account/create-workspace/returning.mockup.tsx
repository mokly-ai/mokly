import { defineScreen } from "@mokly/mokly";

import { CreateWorkspaceReturningScreen } from "../../../../screens/product/account/create-workspace-screen";

export default defineScreen({
  title: "Create workspace · Back to a project",
  description:
    "Create workspace for a reader whose device remembers a project, such as a reader who came from the viewer's Projects panel: Back under Create workspace returns to that project. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/folio-chrome-account.md",
    "docs/protocol/cloud/product-accounts-and-roles.md",
  ],
  tags: ["product", "folio", "account", "default"],
  render: (_props, { viewport }) => (
    <CreateWorkspaceReturningScreen viewport={viewport} />
  ),
});
