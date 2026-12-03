import { defineScreen } from "@mokly/mokly";

import { CliFormPrivateScreen } from "../../../../../screens/product/account/cli-form-screen";

export default defineScreen({
  title: "Publish with the CLI · Private on the free plan",
  description:
    "An owner on the free plan chose Private on the CLI form, with the repository step's control and plan consequence: Private projects are on Team stands beside Open billing, which opens the Billing pane over the form, and Create project waits disabled until the plan is Team. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/billing.md",
    "docs/protocol/cloud/billing-plan-gates.md",
    "docs/protocol/cloud/product-accounts-and-roles.md",
  ],
  tags: ["product", "folio", "account", "plan"],
  render: (_props, { viewport }) => (
    <CliFormPrivateScreen viewport={viewport} />
  ),
});
