import { defineScreen } from "@mokly/mokly";

import { ViewSandboxCommitScreen } from "../../../../../screens/product/viewer/view-sandbox-screens";

export default defineScreen({
  title: "Branch · Live · At a commit",
  description:
    "Standalone — Cal's branch at a commit with no stored render, as its History row opens it: the commit whose build failed. Its view sandbox checks out the commit, follows no push, and the pill names the branch and the commit's short SHA.",
  tags: ["product", "canvas", "viewer", "live", "default"],
  render: (_props, { viewport }) => (
    <ViewSandboxCommitScreen viewport={viewport} />
  ),
});
