import { defineScreen } from "@mokly/mokly";

import { ViewSandboxCommitScreen } from "../../../../../screens/product/viewer/view-sandbox-screens";

export default defineScreen({
  title: "Branch · Live · At a commit",
  description:
    "Standalone — the branch at the commit of a failed publication, as History opens it: no ready publication shows that commit, so its view sandbox checks out the commit, follows no push, and the pill names the commit's short SHA.",
  tags: ["product", "canvas", "viewer", "live", "default"],
  render: (_props, { viewport }) => (
    <ViewSandboxCommitScreen viewport={viewport} />
  ),
});
