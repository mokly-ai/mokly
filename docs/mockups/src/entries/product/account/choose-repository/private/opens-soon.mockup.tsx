import { defineScreen } from "@mokly/mokly";

import { ChooseRepositoryPrivateOpensSoonScreen } from "../../../../../screens/product/account/choose-repository-private";

export default defineScreen({
  title: "Choose repository · Private on the free plan · Billing opens soon",
  description:
    "Upgrade's write refused because this deployment has no billing: Billing opens soon. stands where a refusal's cause would, as a notice with no retry and no reference, Upgrade keeps its label and waits disabled, because no press can succeed, and Create project waits disabled. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/billing.md",
    "docs/protocol/cloud/billing-subscriptions.md",
  ],
  tags: ["product", "folio", "account", "opens-soon"],
  render: (_props, { viewport }) => (
    <ChooseRepositoryPrivateOpensSoonScreen viewport={viewport} />
  ),
});
