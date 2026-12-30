import { defineScreen } from "@mokly/mokly";

import { ThreadStartingScreen } from "../../../../screens/product/viewer/threads-screens";

export default defineScreen({
  title: "Threads · New thread with a message",
  description:
    "Threads — Create thread made the branch and sent the first message. The thread leads the list, the Agent tab shows Claude at work on the message, and the stage keeps main's screens, dimmed under their note, until the live screens start.",
  tags: ["product", "canvas", "viewer", "threads", "starting"],
  useCasePaths: ["app/flows/threads"],
  render: (_, { viewport }) => <ThreadStartingScreen viewport={viewport} />,
});
