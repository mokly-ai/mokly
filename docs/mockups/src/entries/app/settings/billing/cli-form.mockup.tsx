import { defineScreen } from "@mokly/mokly";

import { SettingsBillingCliFormScreen } from "../../../../screens/product/settings/billing-step";

export default defineScreen({
  title: "Billing · Confirming over the CLI form",
  description:
    "The Checkout landing that the CLI form's Upgrade returns to, for an owner who chose Private on the free plan: Billing confirms the subscription, with Confirming your subscription… in the plan's place and nothing to press. On a wide surface the settings dialog lies over the form, which keeps the reader's answers beneath it and which Close returns to; on a compact surface the full-screen Billing route lies in the form's place, and its back control, Publish with the CLI, returns to the form. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/billing.md",
    "docs/protocol/cloud/billing-subscriptions.md",
  ],
  tags: ["product", "folio", "settings", "billing", "confirming"],
  render: (_props, context) => (
    <SettingsBillingCliFormScreen viewport={context.viewport} />
  ),
});
