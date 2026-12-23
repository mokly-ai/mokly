import { defineScreen } from "@mokly/mokly";

import { OAuthAuthorizeOutsideSessionLoadingScreen } from "../../../../screens/product/account/oauth-authorize-outside-screens";

export default defineScreen({
  title: "Connect an outside app · Session loading",
  description:
    "The approval page for an outside app while the session read runs. The server names the app only after that read, so the title says Connect an app, Loading your account… stands in the line under the title, App and Sends access to hold placeholders, Access names the two reads that every outside app holds, Allow, Use another account and Cancel are drawn disabled, and the header holds the identity's placeholder. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/folio-chrome.md",
  ],
  tags: ["product", "folio", "account", "oauth", "loading"],
  render: (_props, { viewport }) => (
    <OAuthAuthorizeOutsideSessionLoadingScreen viewport={viewport} />
  ),
});
