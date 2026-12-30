import { defineScreen } from "@mokly/mokly";

import { PaletteNoBranchesScreen } from "../../../../../../screens/product/viewer/palette-screens";

export default defineScreen({
  title: "Threads · No branches yet",
  description:
    "Command palette · Threads of a project whose repository Mokly has not seen, as during onboarding. An administrator is offered Set up publishing.",
  tags: ["product", "canvas", "viewer", "no-branches"],
  render: (_props, { viewport }) => (
    <PaletteNoBranchesScreen viewport={viewport} />
  ),
});
