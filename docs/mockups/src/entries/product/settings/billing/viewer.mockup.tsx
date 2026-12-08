import { defineScreen } from "@mokly/mokly";

import {
  SettingsBillingBuildScreen,
  SettingsBillingPullRequestScreen,
  SettingsBillingViewerScreen,
} from "../../../../screens/product/settings/billing-viewer";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsBillingViewerScreen,
  "pull-request": SettingsBillingPullRequestScreen,
  build: SettingsBillingBuildScreen,
};

export default defineScreen({
  title: "Billing · Over the viewer",
  description:
    "Billing as a branch's Team card opens it for an owner of a private project on the free plan: on a wide surface the settings dialog over the viewer, whose Close returns to the branch; on a compact surface the full-screen Billing route, whose back control, the project's name, returns to the branch. Upgrade to Team leaves for Stripe's Checkout. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/billing.md",
    "docs/protocol/cloud/viewer-builds.md",
  ],
  tags: ["product", "folio", "settings", "billing", "empty"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "pull-request", "build"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "pull-request",
      title: "Billing · Over the viewer · Pull request",
      description:
        "The same Billing as a pull request's Team card opens it: Close and the compact back control return to the pull request. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "billing", "empty"],
      props: { state: "pull-request" },
    },
    {
      slug: "build",
      title: "Billing · Over the viewer · Refused build",
      description:
        "The same Billing as the card of a build that the plan refused opens it on the build's page: Close and the compact back control return to that build. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "billing", "empty"],
      props: { state: "build" },
    },
  ],
});
