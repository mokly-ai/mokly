import { defineScreen } from "@mokly/mokly";

import { ThreadsManyScreen } from "../../../../screens/product/viewer/threads-screens";

export default defineScreen({
  title: "Threads · Long list",
  description:
    "Threads — more threads than half of the left panel holds, so the list scrolls. The slider between the threads and the catalogue gives either one more room.",
  tags: ["product", "canvas", "viewer", "threads", "default"],
  render: (_, { viewport }) => <ThreadsManyScreen viewport={viewport} />,
});
