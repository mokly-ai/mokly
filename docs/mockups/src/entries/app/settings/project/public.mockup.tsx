import { defineScreen } from "@mokly/mokly";

import { SettingsProjectPublicScreen } from "../../../../screens/product/settings/project-pane";

export default defineScreen({
  title: "Project · Public",
  description:
    "Project — the pane of a public project: Visibility reads Public, and Make private asks to make it private. On a compact surface, the back control of the Checkout landing that the visibility question's Upgrade leads to returns here, because the question closed when the tab left for Checkout. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/billing-plan-gates.md",
  ],
  tags: ["product", "folio", "settings", "public"],
  render: (_props, context) => (
    <SettingsProjectPublicScreen viewport={context.viewport} />
  ),
});
