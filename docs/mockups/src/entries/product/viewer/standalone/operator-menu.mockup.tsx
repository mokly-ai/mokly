import { defineScreen } from "@mokly/mokly";

import { ViewerOperatorMenuScreen } from "../../../../screens/product/viewer/account-menu-screen";

export default defineScreen({
  title: "Standalone · Operator menu",
  description:
    "Standalone — the account menu of an operator, whose verified email the environment lists: Operator stands beneath Settings and opens the operator section on its overview. Every other reader's menu has no Operator item. More, on a narrow bar and on a phone, holds the same account rows.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/viewer-chrome.md",
    "docs/protocol/cloud/viewer-chrome-account.md",
  ],
  tags: ["product", "canvas", "viewer", "menu", "operator"],
  render: (_props, { viewport }) => (
    <ViewerOperatorMenuScreen viewport={viewport} />
  ),
});
