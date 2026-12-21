import { defineScreen } from "@mokly/mokly";

import { ViewSandboxCommitScreen } from "../../../../../screens/product/viewer/view-sandbox-screens";

export default defineScreen({
  title: "Standalone · Live · At a commit",
  description:
    "Standalone — the branch at the commit of a failed publication, as History opens it: no ready publication shows that commit, so its view sandbox checks out the commit, follows no push, and the pill names the commit's short SHA.",
  relatedDocs: [
    "docs/protocol/cloud/view-sandboxes.md",
    "docs/protocol/cloud/viewer-address-state.md",
    "docs/protocol/cloud/viewer-chrome-live-stage.md",
    "docs/protocol/cloud/product-mockups-viewer-builds.md",
  ],
  tags: ["product", "canvas", "viewer", "live", "default"],
  render: (_props, { viewport }) => (
    <ViewSandboxCommitScreen viewport={viewport} />
  ),
});
