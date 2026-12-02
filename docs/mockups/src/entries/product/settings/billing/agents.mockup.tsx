import { defineScreen } from "@mokly/mokly";

import {
  SettingsBillingAgentsAdminScreen,
  SettingsBillingAgentsFreeScreen,
  SettingsBillingAgentsOverageScreen,
  SettingsBillingAgentsScreen,
} from "../../../../screens/product/settings/billing-usage";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsBillingAgentsScreen,
  overage: SettingsBillingAgentsOverageScreen,
  free: SettingsBillingAgentsFreeScreen,
  admin: SettingsBillingAgentsAdminScreen,
};

export default defineScreen({
  title: "Billing · Agents",
  description:
    "Billing — Team read by its owner, with the agent pool under the plan: the session minutes and Mokly credits used this month, the overage, and the limit the owner sets. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/billing.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "overage", "free", "admin"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "overage",
      title: "Billing · Agents · Overage",
      description:
        "Billing — Team past its Mokly credits for the month, on overage up to its limit.",
      tags: ["product", "folio", "settings", "overage"],
      props: { state: "overage" },
    },
    {
      slug: "free",
      title: "Billing · Agents · Free",
      description:
        "Billing — a Free workspace with its session minutes for the month, above the upgrade to Team.",
      tags: ["product", "folio", "settings", "free"],
      props: { state: "free" },
    },
    {
      slug: "admin",
      title: "Billing · Agents · Admin",
      description:
        "Billing — the same Team pool read by an admin, who reads the limit and sets nothing.",
      tags: ["product", "folio", "settings", "admin"],
      props: { state: "admin" },
    },
  ],
});
