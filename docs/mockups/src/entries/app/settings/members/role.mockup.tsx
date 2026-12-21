import { defineScreen } from "@mokly/mokly";

import { SettingsMembersRoleScreen } from "../../../../screens/product/settings/members-forms";

export default defineScreen({
  title: "Members · Change role",
  description:
    "Members — the role modal that Change role… opens for Alex: the role with what it can do, Save role and Cancel. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  render: (_props, context) => (
    <SettingsMembersRoleScreen viewport={context.viewport} />
  ),
});
