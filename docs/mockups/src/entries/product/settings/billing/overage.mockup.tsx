import { defineScreen } from "@mokly/mokly";

import {
  SettingsBillingOverageLimitScreen,
  SettingsBillingOverageScreen,
} from "../../../../screens/product/settings/billing-overage";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsBillingOverageScreen,
  limit: SettingsBillingOverageLimitScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/settings-dialog.md",
  "docs/protocol/cloud/billing.md",
  "docs/protocol/cloud/agent-usage.md",
];

export default defineScreen({
  title: "Billing · Overage",
  description:
    "Billing — Team past its Mokly credits for the month, read by its owner: the agent pool under the plan shows the credits used up and the overage up to the limit that the owner set. Static controls depict the documented action; no live writes occur.",
  relatedDocs,
  tags: ["product", "folio", "settings", "overage"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "limit"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "limit",
      title: "Billing · Overage · Limit reached",
      description:
        "Billing — the same workspace once its overage reached the owner's limit: Mokly credits are used up, the overage fact reads the whole limit as spent, and the owner's limit field with Save limit stays the way to raise it. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "limit"],
      props: { state: "limit" },
    },
  ],
});
