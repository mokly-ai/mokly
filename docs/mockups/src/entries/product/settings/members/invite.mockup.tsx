import { defineScreen } from "@mokly/mokly";

import { SettingsMembersInviteScreen } from "../../../../screens/product/settings/members-forms";

export default defineScreen({
  title: "Members · Invite",
  description:
    "Members — the invite modal that Invite opens: the address, the role with what it can do, the seat it adds, Send invitation and Cancel. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  useCasePaths: ["flows/product-invitation"],
  render: (_props, context) => (
    <SettingsMembersInviteScreen viewport={context.viewport} />
  ),
});
