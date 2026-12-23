import { defineScreen } from "@mokly/mokly";

import { OAuthAuthorizeOutsideUnreadableScreen } from "../../../../screens/product/account/oauth-authorize-outside-screens";

export default defineScreen({
  title: "Connect an outside app · Couldn’t load",
  description:
    "The approval page for an outside app when the read of the app failed for a moment: Connect an app, the browser's account, This app couldn’t load with its reference, and Try again as the one way on, because the page has no app to approve and no checked redirect to send Cancel to. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups-account.md",
    "docs/protocol/cloud/folio-chrome.md",
  ],
  tags: ["product", "folio", "account", "oauth", "error"],
  render: (_props, { viewport }) => (
    <OAuthAuthorizeOutsideUnreadableScreen viewport={viewport} />
  ),
});
