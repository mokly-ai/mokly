import { defineScreen } from "@mokly/mokly";

import { SignInGoogleOpensSoonScreen } from "../../../../screens/product/account/sign-in-screen";

export default defineScreen({
  title: "Sign in · Google opens soon",
  description:
    "Sign in — the toast at the bottom centre that says Google sign-in opens soon, with Continue with Google at rest, Continue with GitHub at rest and the email form ready. Static controls depict the documented action; no live writes occur.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/folio-chrome.md",
    "docs/protocol/cloud/folio-chrome-account.md",
  ],
  tags: ["product", "folio", "account", "google-opens-soon"],
  render: (_props, { viewport }) => (
    <SignInGoogleOpensSoonScreen viewport={viewport} />
  ),
});
