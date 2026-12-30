import { defineScreen } from "@mokly/mokly";

import { ViewSandboxReaderScreen } from "../../../../../screens/product/viewer/view-sandbox-screens";

export default defineScreen({
  title: "Branch · Live · Reader",
  description:
    "Standalone — Sam, a reviewer without member access, opens the branch: every reader of the project gets the live screens of its view sandbox, and he has no Threads panel.",
  tags: ["product", "canvas", "viewer", "live", "default"],
  render: (_props, { viewport }) => (
    <ViewSandboxReaderScreen viewport={viewport} />
  ),
});
