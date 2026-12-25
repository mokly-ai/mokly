import { defineScreen } from "@mokly/mokly";

import { PaletteHistoryUploadsScreen } from "../../../../../../screens/product/viewer/palette-screens";

export default defineScreen({
  title: "History · Uploads",
  description:
    "Command palette · History of a project with no GitHub link, which has no commits to read: its uploads by day, newest first, each row its time and its short SHA, and Current on the upload the stage shows. Upload failed at a row's end is the only status, and that row is no link, because the upload left nothing to open. The project has no repository to push to, so the bar has no New branch and the right panel no Agent tab. No drawing shows this project's viewer, so the other rows and Close are no links here.",
  tags: ["product", "canvas", "viewer", "default"],
  render: (_props, { viewport }) => (
    <PaletteHistoryUploadsScreen viewport={viewport} />
  ),
});
