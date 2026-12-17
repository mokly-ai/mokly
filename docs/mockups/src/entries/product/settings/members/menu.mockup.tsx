import { defineScreen } from "@mokly/mokly";

import { SettingsMembersMenuScreen } from "../../../../screens/product/settings/members-pane";

export default defineScreen({
  title: "Members · Row menu",
  description:
    "Members — Alex's row menu, open: Change role… and Remove from workspace…, a popover under the trigger on desktop and a sheet over the layer on mobile. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "menu"],
  render: (_props, context) => (
    <SettingsMembersMenuScreen viewport={context.viewport} />
  ),
});
