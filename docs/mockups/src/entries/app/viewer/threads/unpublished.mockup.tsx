import { defineScreen } from "@mokly/mokly";

import { ThreadUnpublishedScreen } from "../../../../screens/product/viewer/threads-screens";

export default defineScreen({
  title: "Threads · Nothing published",
  description:
    "Threads — Alex's thread, whose branch has nothing published. The stage holds no catalogue, so the Threads panel floats alone beside its card.",
  tags: ["product", "canvas", "viewer", "threads", "default"],
  render: (_, { viewport }) => <ThreadUnpublishedScreen viewport={viewport} />,
});
