import { defineScreen } from "@mokly/mokly";

import {
  SettingsBillingAgentScreen,
  SettingsBillingBuildScreen,
  SettingsBillingPullRequestScreen,
  SettingsBillingViewerScreen,
} from "../../../../screens/product/settings/billing-viewer";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsBillingViewerScreen,
  "pull-request": SettingsBillingPullRequestScreen,
  build: SettingsBillingBuildScreen,
  agent: SettingsBillingAgentScreen,
};

export default defineScreen({
  title: "Billing · Confirming over the viewer",
  description:
    "The Checkout landing that the Upgrade of a branch's Team card returns to, for an owner of a private project on the free plan: Billing confirms the subscription, with Confirming your subscription… in the plan's place and nothing to press. On a wide surface the settings dialog lies over the viewer, and Close returns to the branch; on a compact surface the full-screen Billing route lies in the branch's place, and its back control, the project's name, returns to the branch. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/billing.md",
    "docs/protocol/cloud/billing-subscriptions.md",
    "docs/protocol/cloud/viewer-builds.md",
  ],
  tags: ["product", "folio", "settings", "billing", "confirming"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "pull-request", "build", "agent"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "pull-request",
      title: "Billing · Confirming over the viewer · Pull request",
      description:
        "The same landing after the Upgrade of a pull request's Team card: Close and the compact back control return to the pull request. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "billing", "confirming"],
      props: { state: "pull-request" },
    },
    {
      slug: "build",
      title: "Billing · Confirming over the viewer · Refused build",
      description:
        "The same landing after the Upgrade of the card of a build that the plan refused, on the build's page: Close and the compact back control return to that build. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "billing", "confirming"],
      props: { state: "build" },
    },
    {
      slug: "agent",
      title: "Billing · Confirming over the viewer · Agent tab",
      description:
        "The same landing after the Upgrade of the Agent tab's Team card, which says that agent sessions on private projects are on Team: Close and the compact back control return to the branch with the Agent tab open. Static controls depict the documented action; no live writes occur.",
      relatedDocs: [
        "docs/protocol/cloud/product-mockups.md",
        "docs/protocol/cloud/settings-dialog.md",
        "docs/protocol/cloud/billing.md",
        "docs/protocol/cloud/billing-subscriptions.md",
        "docs/protocol/cloud/viewer-chrome-agent.md",
      ],
      tags: ["product", "folio", "settings", "billing", "confirming"],
      props: { state: "agent" },
    },
  ],
});
