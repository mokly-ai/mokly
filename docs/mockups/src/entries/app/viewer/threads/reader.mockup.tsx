import { defineScreen } from "@mokly/mokly";

import { ThreadsReaderScreen } from "../../../../screens/product/viewer/threads-screens";

export default defineScreen({
  title: "Threads · Reviewer",
  description:
    "Threads — Sam, a reviewer, sees every thread and opens each one. The panel draws no + and no row menu.",
  tags: ["product", "canvas", "viewer", "threads", "default"],
  render: (_, { viewport }) => <ThreadsReaderScreen viewport={viewport} />,
});
