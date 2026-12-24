import { defineScreen } from "@mokly/mokly";

import { ViewerVersionScreen } from "../../../../screens/product/viewer/version-screen";

export default defineScreen({
  title: "Branch · Viewer version",
  description:
    "The published viewer reports an incompatible catalogue. Cloud chrome keeps one Reload action and closed diagnostic details.",
  tags: ["product", "canvas", "viewer", "version"],
  render: (_props, { viewport }) => <ViewerVersionScreen viewport={viewport} />,
});
