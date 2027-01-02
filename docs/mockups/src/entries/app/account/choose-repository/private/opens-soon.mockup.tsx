import { defineScreen } from "@mokly/mokly";

import { ChooseRepositoryPrivateOpensSoonScreen } from "../../../../../screens/product/account/choose-repository-private";

export default defineScreen({
  title: "Choose repository · Private on the free plan · Billing opens soon",
  description:
    "The step where the deployment has no billing: Billing opens soon. stands above Upgrade before any press, as a notice with no retry and no reference, Upgrade keeps its label and waits disabled, because no press can succeed, and Create project waits disabled. Static controls depict the documented action; no live writes occur.",
  tags: ["product", "folio", "account", "opens-soon"],
  render: (_props, { viewport }) => (
    <ChooseRepositoryPrivateOpensSoonScreen viewport={viewport} />
  ),
});
