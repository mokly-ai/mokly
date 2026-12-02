import { defineScreen } from "@mokly/mokly";

import { SettingsBillingOverageScreen } from "../../../../screens/product/settings/billing-overage";

export default defineScreen({
  title: "Billing · Overage",
  description:
    "Billing — Team past its Mokly credits for the month, read by its owner: the agent pool under the plan shows the credits used up and the overage up to the limit that the owner set. Static controls depict the documented action; no live writes occur.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/billing.md",
  ],
  tags: ["product", "folio", "settings", "overage"],
  render: (_props, context) => (
    <SettingsBillingOverageScreen viewport={context.viewport} />
  ),
});
