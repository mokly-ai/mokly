import { defineScreen } from "@mokly/mokly";

import { ProjectCreatedCopyRefusedScreen } from "../../../../screens/product/account/project-created-screen";

export default defineScreen({
  title: "Project created · Copy refused",
  description:
    "A browser that would not take the setup prompt on the clipboard: the prompt stays on screen with the project's config path in its init command, Copy prompt keeps its label beneath the sentence that says how to copy it by hand, and no reference is shown, because nothing was sent. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/product-accounts-and-roles.md",
    "docs/protocol/cloud/folio-chrome.md",
  ],
  tags: ["product", "folio", "account", "copy-refused"],
  render: (_props, { viewport }) => (
    <ProjectCreatedCopyRefusedScreen viewport={viewport} />
  ),
});
