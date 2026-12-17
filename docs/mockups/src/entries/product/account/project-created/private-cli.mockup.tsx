import { defineScreen } from "@mokly/mokly";

import { ProjectCreatedPrivateCliScreen } from "../../../../screens/product/account/project-created-screen";

export default defineScreen({
  title: "Project created · Private CLI project",
  description:
    "A private project, which the CLI form creates on Team: it has no repository link and cannot build, so nothing is publishing, Open project leads into the project's viewer, Set up with an agent shows the setup prompt for the default config path with Copy prompt, Publish from CI is the link beneath the body, and the Visibility fact reads Private. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/product-accounts-and-roles.md",
    "docs/protocol/cloud/billing-plan-gates.md",
  ],
  tags: ["product", "folio", "account", "private"],
  render: (_props, { viewport }) => (
    <ProjectCreatedPrivateCliScreen viewport={viewport} />
  ),
});
