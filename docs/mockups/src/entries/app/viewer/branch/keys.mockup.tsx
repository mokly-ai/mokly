import { defineScreen } from "@mokly/mokly";

import { ViewerKeySheetScreen } from "../../../../screens/product/viewer/key-sheet-screen";

export default defineScreen({
  title: "Branch · Keyboard shortcuts",
  description:
    "Standalone — the key sheet that `?` opens over the viewer: every key of the viewer by group, with the Single-key shortcuts switch on, as by default. The Project group lists Agent, Switch branch and History. Shift+B and Shift+H open Branches and History in the command palette. The viewer's Appearance key is absent, because the account menu sets the theme. A phone draws the sheet as a bottom sheet with one column.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/viewer.md",
    "docs/protocol/cloud/viewer-chrome.md",
  ],
  tags: ["product", "canvas", "viewer", "default"],
  render: (_props, { viewport }) => (
    <ViewerKeySheetScreen viewport={viewport} />
  ),
});
