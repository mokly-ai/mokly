import { defineScreen } from "@mokly/mokly";

import { GuestDraftScreen } from "../../../../screens/product/viewer/guest-draft-screen";

export default defineScreen({
  title: "Draft b-open",
  description: "Draft.",
  tags: ["product"],
  render: (_props, { viewport }) => <GuestDraftScreen viewport={viewport} guest="b" open={true} />,
});
