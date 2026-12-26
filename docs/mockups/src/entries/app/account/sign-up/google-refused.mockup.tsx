import { defineScreen } from "@mokly/mokly";

import { SignUpGoogleRefusedScreen } from "../../../../screens/product/account/sign-up-screen";

export default defineScreen({
  title: "Sign up · Google refused",
  description:
    "Sign up — the start Mokly refused, reported in the toast at the bottom centre, with Continue with Google back at rest and Continue with GitHub and the email form at rest. Static controls depict the documented action; no live writes occur.",
  tags: ["product", "folio", "account", "google-refused"],
  render: (_props, { viewport }) => (
    <SignUpGoogleRefusedScreen viewport={viewport} />
  ),
});
