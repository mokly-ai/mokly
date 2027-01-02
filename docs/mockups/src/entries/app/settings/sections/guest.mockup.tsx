import { defineScreen } from "@mokly/mokly";

import { SettingsSectionsGuestScreen } from "../../../../screens/product/settings/sections-pane";

export default defineScreen({
  title: "Settings · Guest of a project",
  description:
    "Settings — a guest of one project, who belongs to no workspace, finds their own panes and the project's. Static controls depict the documented action; no live writes occur.",

  tags: ["product", "folio", "settings", "guest"],
  render: (_props, context) => (
    <SettingsSectionsGuestScreen viewport={context.viewport} />
  ),
});
