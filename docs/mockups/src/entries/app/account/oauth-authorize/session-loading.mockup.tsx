import { defineScreen } from "@mokly/mokly";

import { OAuthAuthorizeSessionLoadingScreen } from "../../../../screens/product/account/oauth-authorize-screen";

export default defineScreen({
  title: "Sign in to the Mokly CLI · Session loading",
  description:
    "The approval page while the session read runs: the confirmation's own layout, with Sign in to the Mokly CLI, Loading your account… in the line under the title in place of the account, the request from the address as text, Allow, Use another account and Cancel drawn disabled, and the identity's placeholder in the header. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/folio-chrome.md",
  ],
  tags: ["product", "folio", "account", "oauth", "loading"],
  render: (_props, { viewport }) => (
    <OAuthAuthorizeSessionLoadingScreen viewport={viewport} />
  ),
});
