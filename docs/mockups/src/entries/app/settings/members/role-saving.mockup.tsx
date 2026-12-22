import { defineScreen } from "@mokly/mokly";

import { SettingsMembersRoleSavingScreen } from "../../../../screens/product/settings/members-forms";

export default defineScreen({
  title: "Members · Saving a role",
  description:
    "Members — Save role's write: the control is busy with Saving…, the role and Cancel wait disabled, and screen readers hear Saving role. The modal inserts nothing. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "pending"],
  render: (_props, context) => (
    <SettingsMembersRoleSavingScreen viewport={context.viewport} />
  ),
});
