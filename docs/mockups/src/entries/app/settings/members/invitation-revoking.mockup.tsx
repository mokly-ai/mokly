import { defineScreen } from "@mokly/mokly";

import { SettingsMembersInvitationRevokingScreen } from "../../../../screens/product/settings/members-revoke";

export default defineScreen({
  title: "Members · Revoking an invitation",
  description:
    "Members — Revoke invitation's write: the control is busy with Revoking…, Keep invitation waits disabled, and screen readers hear Revoking invitation. The modal inserts nothing. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "pending"],
  render: (_props, context) => (
    <SettingsMembersInvitationRevokingScreen viewport={context.viewport} />
  ),
});
