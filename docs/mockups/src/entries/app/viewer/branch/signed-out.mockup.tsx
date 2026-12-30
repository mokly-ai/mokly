import { defineScreen } from "@mokly/mokly";

import { ViewerSignedOutScreen } from "../../../../screens/product/viewer/signed-out-screen";

export default defineScreen({
  title: "Branch · Signed out",
  description:
    "Standalone — a public project's viewer for a reader who is not signed in. The bar names the workspace and project in text, with no switcher, and offers Sign in in the avatar's place. The Threads panel and the Agent tab are absent. A narrow bar offers Sign in in More, which holds History, Share, Theme, Sign in, Docs and Changelog, and a phone opens More as a bottom sheet.",

  tags: ["product", "canvas", "viewer", "account"],
  render: (_props, { viewport }) => (
    <ViewerSignedOutScreen viewport={viewport} />
  ),
});
