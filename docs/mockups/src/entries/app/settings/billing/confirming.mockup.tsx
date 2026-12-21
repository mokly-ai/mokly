import { defineScreen } from "@mokly/mokly";

import { SettingsBillingConfirmingScreen } from "../../../../screens/product/settings/billing-pane";
import {
  SettingsBillingConfirmingProjectScreen,
  SettingsBillingConfirmingWorkspaceScreen,
} from "../../../../screens/product/settings/billing-panes";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsBillingConfirmingScreen,
  project: SettingsBillingConfirmingProjectScreen,
  workspace: SettingsBillingConfirmingWorkspaceScreen,
};

export default defineScreen({
  title: "Billing · Confirming",
  description:
    "Billing — returned from Checkout, re-reading billing until the subscription is confirmed: the facts wait, each value a bar, with Confirming your subscription… in the plan's place. Static controls depict the documented action; no live writes occur.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/billing.md",
    "docs/protocol/cloud/billing-subscriptions.md",
  ],
  tags: ["product", "folio", "settings", "confirming"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "project", "workspace"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "project",
      title: "Billing · Confirming · Project pane",
      description:
        "The Checkout landing that the Upgrade of the Project pane's visibility question returns to, for an owner whose plan refused to make a public project private: on a wide surface Billing confirms the subscription in the dialog over the viewer, and Close returns to the viewer; on a compact surface the full-screen Billing route lies in the pane's place, and its back control, Project, returns to the pane, where the project is still public. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "confirming"],
      props: { state: "project" },
    },
    {
      slug: "workspace",
      title: "Billing · Confirming · Workspace pane",
      description:
        "The Checkout landing that the Upgrade of the Workspace pane's plan line returns to, for an owner of a workspace back on the free plan: on a wide surface Billing confirms the subscription in the dialog over the viewer, and Close returns to the viewer; on a compact surface the full-screen Billing route lies in the pane's place, and its back control, Workspace, returns to the pane. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "confirming"],
      props: { state: "workspace" },
    },
  ],
});
