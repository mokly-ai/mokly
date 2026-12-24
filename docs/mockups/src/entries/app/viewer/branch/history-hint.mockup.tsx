import { defineScreen } from "@mokly/mokly";

import { ViewerStandaloneHistoryHintScreen } from "../../../../screens/product/viewer/standalone-screen";

export default defineScreen({
  title: "Branch · History hovered",
  description:
    "Standalone — the pointer is on History, whose clock stands alone in the bar. Its key tooltip names the control and Shift+H, the key that opens History. A phone has no hover, and its History is a row of More.",

  tags: ["product", "canvas", "viewer", "default"],
  render: (_props, { viewport }) => (
    <ViewerStandaloneHistoryHintScreen viewport={viewport} />
  ),
});
