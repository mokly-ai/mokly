import { defineUseCase } from "@mokly/mokly";

export default defineUseCase({
  title: "Upgrade to Team for a private project",
  description:
    "Cal wants the new project private, so he upgrades the workspace from the free plan to Team before he creates it.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/billing-plan-gates.md",
    "docs/protocol/cloud/billing-subscriptions.md",
  ],
  tags: ["product", "folio"],
  steps: [
    {
      screenPath: "product/account/choose-repository",
      title: "Choose Mokly Cloud",
      description: "On the free plan, Visibility starts at Public.",
    },
    {
      screenPath: "product/account/choose-repository/private",
      title: "Choose Private",
      description:
        "Private projects are on Team, so the form offers Upgrade and keeps Create project disabled.",
    },
    {
      screenPath: "product/account/choose-repository/private/opening",
      title: "Press Upgrade",
      description:
        "Upgrade reads Opening… while the tab leaves for Stripe's hosted Checkout, which comes next. The catalogue does not draw Stripe's page.",
    },
    {
      screenPath: "product/settings/billing/repository-step",
      title: "Return from Checkout",
      description:
        "Billing confirms the subscription over the form. On a wide screen, Cal closes the dialog once the plan reads Team. On a phone, Billing replaces the form, Choose a repository leads back to it, and the form returns by itself once the plan reads Team.",
    },
    {
      screenPath: "product/account/choose-repository/private/team",
      title: "Create the project",
      description:
        "The form kept Cal's answers, and the plan reads Team: Private stays chosen, Upgrade is gone and Create project is enabled.",
    },
    {
      screenPath: "product/account/project-created/private",
      title: "Open the private project",
      description:
        "The Visibility fact reads Private, and Mokly is publishing main.",
    },
    {
      screenPath: "product/viewer/standalone/live/starting",
      title: "Open the live screens",
      description:
        "Open project opens the project's viewer, where the stage starts the default branch's view sandbox.",
    },
  ],
});
