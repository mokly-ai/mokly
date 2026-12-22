import { defineScreen } from "@mokly/mokly";

import { SettingsBillingLimitRefusedScreen } from "../../../../screens/product/settings/billing-limit";

export default defineScreen({
  title: "Billing · Overage limit refused",
  description:
    "Billing — Save limit refused while Mokly was busy, read by the workspace's owner: the cause stands above the control, which reads Try again, the request's reference sits in Details beneath it, and the limit stays in its field. Manage billing sent nothing, so it keeps its label. Static controls depict the documented action; no live writes occur.",
  tags: ["product", "folio", "settings", "refused"],
  render: (_props, context) => (
    <SettingsBillingLimitRefusedScreen viewport={context.viewport} />
  ),
});
