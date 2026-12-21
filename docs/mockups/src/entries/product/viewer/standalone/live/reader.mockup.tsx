import { defineScreen } from "@mokly/mokly";

import { ViewSandboxReaderScreen } from "../../../../../screens/product/viewer/view-sandbox-screens";

export default defineScreen({
  title: "Standalone · Live · Reader",
  description:
    "Standalone — Sam, a reviewer without member access, opens the branch: every reader of the project gets the live screens of its view sandbox, with Live, and his bar offers no New branch.",
  relatedDocs: [
    "docs/protocol/cloud/view-sandboxes.md",
    "docs/protocol/cloud/viewer-address-state.md",
    "docs/protocol/cloud/viewer-chrome-live-stage.md",
    "docs/protocol/cloud/product-mockups-viewer-builds.md",
  ],
  tags: ["product", "canvas", "viewer", "live", "default"],
  render: (_props, { viewport }) => (
    <ViewSandboxReaderScreen viewport={viewport} />
  ),
});
