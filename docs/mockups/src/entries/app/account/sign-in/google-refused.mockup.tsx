import { defineScreen } from "@mokly/mokly";

import { SignInGoogleRefusedScreen } from "../../../../screens/product/account/sign-in-screen";

export default defineScreen({
  title: "Sign in · Google refused",
  description:
    "Sign in — the start Mokly refused, reported in the toast at the bottom centre, with Continue with Google back at rest and Continue with GitHub and the email form at rest. Static controls depict the documented action; no live writes occur.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/folio-chrome.md",
    "docs/protocol/cloud/folio-chrome-account.md",
  ],
  tags: ["product", "folio", "account", "google-refused"],
  render: (_props, { viewport }) => (
    <SignInGoogleRefusedScreen viewport={viewport} />
  ),
});
