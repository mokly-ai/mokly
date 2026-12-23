import { defineScreen } from "@mokly/mokly";

import { SignInGoogleConnectingScreen } from "../../../../screens/product/account/sign-in-screen";

export default defineScreen({
  title: "Sign in · Connecting to Google",
  description:
    "Sign in while Continue with Google's write runs: the control keeps its place and reads Connecting… with the busy spinner until the page leaves for Google, screen readers hear Connecting to Google, and Continue with GitHub and the email form stay at rest. The form inserts nothing. Static controls depict the documented action; no live writes occur.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/folio-chrome.md",
    "docs/protocol/cloud/folio-chrome-account.md",
  ],
  tags: ["product", "folio", "account", "loading"],
  render: (_props, { viewport }) => (
    <SignInGoogleConnectingScreen viewport={viewport} />
  ),
});
