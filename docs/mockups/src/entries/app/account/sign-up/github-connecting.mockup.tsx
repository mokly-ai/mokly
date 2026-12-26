import { defineScreen } from "@mokly/mokly";

import { SignUpGitHubConnectingScreen } from "../../../../screens/product/account/sign-up-screen";

export default defineScreen({
  title: "Sign up · Connecting to GitHub",
  description:
    "Sign up while Continue with GitHub's write runs: the control keeps its place and reads Connecting… with the busy spinner until the page leaves for GitHub, screen readers hear Connecting to GitHub, and Continue with Google and the email form stay at rest. The form inserts nothing. Static controls depict the documented action; no live writes occur.",

  tags: ["product", "folio", "account", "loading"],
  render: (_props, { viewport }) => (
    <SignUpGitHubConnectingScreen viewport={viewport} />
  ),
});
