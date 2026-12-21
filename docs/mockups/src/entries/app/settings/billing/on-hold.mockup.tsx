import { defineScreen } from "@mokly/mokly";

import {
  SettingsBillingOnHoldAdminScreen,
  SettingsBillingOnHoldDeletionScreen,
  SettingsBillingOnHoldNoPeriodScreen,
  SettingsBillingOnHoldPriceScreen,
  SettingsBillingOnHoldScreen,
} from "../../../../screens/product/settings/billing-on-hold";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsBillingOnHoldScreen,
  admin: SettingsBillingOnHoldAdminScreen,
  "no-billing-period": SettingsBillingOnHoldNoPeriodScreen,
  "price-unverified": SettingsBillingOnHoldPriceScreen,
  "deletion-started": SettingsBillingOnHoldDeletionScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/settings-dialog.md",
  "docs/protocol/cloud/billing.md",
  "docs/protocol/cloud/agent-usage.md",
];

const tail =
  " Static controls depict the documented action; no live writes occur.";

export default defineScreen({
  title: "Billing · Overage on hold",
  description:
    "Billing — a Team workspace whose subscription has no confirmed metered item, read by its owner: Mokly credits are used up, no overage is spent, and one line under the limit field says that overage is on hold until Mokly sets it up. Save limit stays." +
    tail,
  relatedDocs,
  tags: ["product", "folio", "settings", "overage"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: [
          "default",
          "admin",
          "no-billing-period",
          "price-unverified",
          "deletion-started",
        ],
      },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "admin",
      title: "Billing · Overage on hold · Admin",
      description:
        "Billing — the same workspace read by an admin: the line stands under the Overage limit fact, with no actions." +
        tail,
      tags: ["product", "folio", "settings", "admin"],
      props: { state: "admin" },
    },
    {
      slug: "no-billing-period",
      title: "Billing · Overage on hold · No billing period",
      description:
        "Billing — a live Team subscription whose period start Mokly has not read, read by its owner: the plan renews on 15 Oct with Manage billing, the pool resets on 15 Oct, and the line under the limit field says that overage is on hold until Mokly can confirm its billing period." +
        tail,
      props: { state: "no-billing-period" },
    },
    {
      slug: "price-unverified",
      title: "Billing · Overage on hold · Price unverified",
      description:
        "Billing — Mokly could not verify its overage price, read by the owner: the line says that overage is on hold until Mokly confirms its overage billing." +
        tail,
      props: { state: "price-unverified" },
    },
    {
      slug: "deletion-started",
      title: "Billing · Overage on hold · Deletion started",
      description:
        "Billing — an owner started to delete the workspace and the deletion failed, read by the owner: the line says that overage stopped." +
        tail,
      props: { state: "deletion-started" },
    },
  ],
});
