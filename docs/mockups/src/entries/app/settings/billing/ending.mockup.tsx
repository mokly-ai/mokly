import { defineScreen } from "@mokly/mokly";

import { SettingsBillingEndingScreen } from "../../../../screens/product/settings/billing-pane";

export default defineScreen({
  title: "Billing · Ending",
  description:
    "Billing — cancelled, and Team until the period it is paid for ends. Static controls depict the documented action; no live writes occur.",

  tags: ["product", "folio", "settings", "ending"],
  render: (_props, context) => (
    <SettingsBillingEndingScreen viewport={context.viewport} />
  ),
});
