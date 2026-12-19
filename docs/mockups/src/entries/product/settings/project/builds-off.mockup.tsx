import { defineScreen } from "@mokly/mokly";

import { SettingsProjectBuildsOffScreen } from "../../../../screens/product/settings/project-builds-screens";

export default defineScreen({
  title: "Project · Automatic builds off",
  description:
    "Project — a project whose Automatic builds is off: Branch builds has effect only while Automatic builds is on, so its switch beneath is disabled at its stored value. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/viewer-builds.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  render: (_props, context) => (
    <SettingsProjectBuildsOffScreen viewport={context.viewport} />
  ),
});
