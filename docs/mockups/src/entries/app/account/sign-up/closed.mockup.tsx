import { defineScreen } from "@mokly/mokly";

import { SignUpClosedScreen } from "../../../../screens/product/account/sign-up-screen";

export default defineScreen({
  title: "Sign up · Closed",
  description:
    "Sign up — the operator closed new accounts, so the page says so in place of the form before the reader tries, and keeps the way to sign in for a reader who has an account. A sign-in link or a GitHub sign-in that would make a new account lands on its refusal.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/folio-chrome-account.md",
    "docs/protocol/cloud/operator-switches.md",
  ],
  tags: ["product", "folio", "account", "closed"],
  render: (_props, { viewport }) => <SignUpClosedScreen viewport={viewport} />,
});
