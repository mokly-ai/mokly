import { defineScreen } from "@mokly/mokly";

import { SettingsBillingCliFormScreen } from "../../../../screens/product/settings/billing-step";

export default defineScreen({
  title: "Billing · Over the CLI form",
  description:
    "Billing as the CLI form's Open billing opens it for an owner who chose Private on the free plan: on a wide surface the settings dialog over the form, which keeps the reader's answers beneath it and which Close returns to; on a compact surface the full-screen Billing route in the form's place, whose back control, Publish with the CLI, returns to the form. Upgrade to Team leaves for Stripe's Checkout. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/billing.md",
    "docs/protocol/cloud/billing-subscriptions.md",
  ],
  tags: ["product", "folio", "settings", "billing", "empty"],
  render: (_props, context) => (
    <SettingsBillingCliFormScreen viewport={context.viewport} />
  ),
});
