import { defineScreen } from "@mokly/mokly";

import { ThreadStartedScreen } from "../../../../screens/product/viewer/threads-screens";

export default defineScreen({
  title: "Threads · New thread without a message",
  description:
    "Threads — Cal made a thread with a title alone. Its branch starts at main's commit, so the stage shows main's screens, and the Agent tab waits for the first message.",
  tags: ["product", "canvas", "viewer", "threads", "default"],
  render: (_, { viewport }) => <ThreadStartedScreen viewport={viewport} />,
});
