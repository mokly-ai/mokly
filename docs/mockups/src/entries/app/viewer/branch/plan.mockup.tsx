import { defineScreen } from "@mokly/mokly";

import { ViewerStandalonePlanScreen } from "../../../../screens/product/viewer/standalone-screen";

export default defineScreen({
  title: "Branch · Private on the free plan",
  description:
    "Standalone — a private project on the free plan, which takes no new publication. The stage offers an owner Upgrade, which starts Stripe's Checkout in one press and leads to the Checkout landing over this page, and the branch beside it may still hold a publication this project kept.",

  tags: ["product", "canvas", "viewer", "plan"],
  render: (_props, { viewport }) => (
    <ViewerStandalonePlanScreen viewport={viewport} />
  ),
});
