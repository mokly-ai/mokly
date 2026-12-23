import { defineScreen } from "@mokly/mokly";

import { SettingsBillingLimitSavingScreen } from "../../../../screens/product/settings/billing-limit";

export default defineScreen({
  title: "Billing · Saving the overage limit",
  description:
    "Billing — Save limit's write on Team, read by its owner: the control keeps its place and reads Saving… with the busy spinner, screen readers hear Saving the overage limit, and the limit stays in its field, which waits disabled. Manage billing keeps its label, and the pane inserts nothing. Static controls depict the documented action; no live writes occur.",
  tags: ["product", "folio", "settings", "pending"],
  render: (_props, context) => (
    <SettingsBillingLimitSavingScreen viewport={context.viewport} />
  ),
});
