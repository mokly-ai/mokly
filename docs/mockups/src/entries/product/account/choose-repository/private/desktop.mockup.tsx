import { defineScreen } from "@mokly/mokly";

import { ChooseRepositoryPrivateDesktopScreen } from "../../../../../screens/product/account/choose-repository-private";

export default defineScreen({
  title: "Choose repository · Private on the free plan · Desktop app",
  description:
    "The step in the desktop app's window, read by an owner who chose Private on the free plan: Upgrade keeps its label, carries the external glyph and opens Stripe's Checkout in the browser, so the window stays on the step, and Create project waits disabled until the plan is Team. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/product-mockups-account-desktop.md",
    "docs/protocol/cloud/desktop-app.md",
    "docs/protocol/cloud/billing.md",
  ],
  tags: ["product", "folio", "account", "desktop"],
  render: (_props, { viewport }) => (
    <ChooseRepositoryPrivateDesktopScreen viewport={viewport} />
  ),
});
