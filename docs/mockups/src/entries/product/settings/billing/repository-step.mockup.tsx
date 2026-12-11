import { defineScreen } from "@mokly/mokly";

import { SettingsBillingRepositoryStepScreen } from "../../../../screens/product/settings/billing-step";

export default defineScreen({
  title: "Billing · Confirming over the repository step",
  description:
    "The Checkout landing that the repository step's Upgrade returns to, for an owner who chose Private on the free plan: Billing confirms the subscription, with Confirming your subscription… in the plan's place and nothing to press. On a wide surface the settings dialog lies over the step, which keeps the reader's answers beneath it and which Close returns to; on a compact surface the full-screen Billing route lies in the step's place, and its back control, Choose a repository, returns to the step. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/billing.md",
    "docs/protocol/cloud/billing-subscriptions.md",
  ],
  useCasePaths: ["flows/product-private-project"],
  tags: ["product", "folio", "settings", "billing", "confirming"],
  render: (_props, context) => (
    <SettingsBillingRepositoryStepScreen viewport={context.viewport} />
  ),
});
