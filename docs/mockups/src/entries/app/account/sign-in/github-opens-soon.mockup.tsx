import { defineScreen } from "@mokly/mokly";

import { SignInGitHubOpensSoonScreen } from "../../../../screens/product/account/sign-in-screen";

export default defineScreen({
  title: "Sign in · GitHub opens soon",
  description:
    "Sign in — the toast at the bottom centre that says GitHub sign-in opens soon, with Continue with GitHub at rest, Continue with Google at rest and the email form ready. Static controls depict the documented action; no live writes occur.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/folio-chrome.md",
    "docs/protocol/cloud/folio-chrome-account.md",
  ],
  tags: ["product", "folio", "account", "github-opens-soon"],
  render: (_props, { viewport }) => (
    <SignInGitHubOpensSoonScreen viewport={viewport} />
  ),
});
