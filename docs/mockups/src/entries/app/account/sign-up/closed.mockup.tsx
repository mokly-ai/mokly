import { defineScreen } from "@mokly/mokly";

import { SignUpClosedScreen } from "../../../../screens/product/account/sign-up-screen";

export default defineScreen({
  title: "Sign up · Closed",
  description:
    "Sign up — the operator closed new accounts, so the page shows a notice instead of the email form and the GitHub and Google buttons. Readers who have an account can still go to sign in. An email link, GitHub or Google sign-in that would make a new account lands on its refusal.",

  tags: ["product", "folio", "account", "closed"],
  render: (_props, { viewport }) => <SignUpClosedScreen viewport={viewport} />,
});
