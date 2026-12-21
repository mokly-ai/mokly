import { defineScreen } from "@mokly/mokly";

import { ViewerBuildBunScreen } from "../../../../../screens/product/viewer/build-screen";

export default defineScreen({
  title: "Build · Bun",
  description:
    "Build — a branch that moved to Bun, with nothing published yet: the checkout ran, the lockfile search found bun.lock, and Install runs bun install --frozen-lockfile, with Cancel. The switcher's row for the branch opens it.",
  relatedDocs: [
    "docs/protocol/cloud/viewer-builds.md",
    "docs/protocol/cloud/product-mockups-viewer.md",
    "docs/protocol/cloud/cloud-build-runner.md",
  ],
  tags: ["product", "canvas", "viewer", "build"],
  render: (_props, { viewport }) => (
    <ViewerBuildBunScreen viewport={viewport} />
  ),
});
