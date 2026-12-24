import { defineScreen } from "@mokly/mokly";

import { CallbackPendingScreen } from "../../../../screens/product/account/callback-screen";

export default defineScreen({
  title: "Sign-in link · Pending",
  description:
    "The shared email, preview and desktop landing while sign-in completes.",

  tags: ["product", "folio", "account", "callback", "pending"],
  useCasePaths: ["app/flows/desktop-sign-in"],
  render: (_props, { viewport }) => (
    <CallbackPendingScreen viewport={viewport} />
  ),
});
