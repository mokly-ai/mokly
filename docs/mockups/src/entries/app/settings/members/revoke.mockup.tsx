import { defineScreen } from "@mokly/mokly";

import { SettingsMembersRevokeScreen } from "../../../../screens/product/settings/members-revoke";

export default defineScreen({
  title: "Members · Revoke an invitation",
  description:
    "Members — Revoke invitation from an invitation's row menu, asked over the list: Revoke invitation or Keep invitation. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  render: (_props, context) => (
    <SettingsMembersRevokeScreen viewport={context.viewport} />
  ),
});
