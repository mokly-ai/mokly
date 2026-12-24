import { defineScreen } from "@mokly/mokly";

import { SiteGalleryScreen } from "../../screens/design/site/gallery_screen";

export default defineScreen({
  description:
    "The gallery page, which the header, the menu, the footer and the home's See real projects open: real public projects as frames on the canvas, two columns on desktop and one on mobile, with the first frame selected. Each frame is one link that opens the project's page in the application for a reader with no account, drawn by the viewer's signed-out screen. Each frame shows a picture of one of the project's own screens in the page's scheme, captured from the ready publication of its default branch. The page closes with the address that an owner writes to for a listing.",
  render: (_props, context) => (
    <SiteGalleryScreen viewport={context.viewport} />
  ),
  tags: ["site", "canvas"],
  title: "Gallery",
  useCasePaths: ["marketing-site/tour"],
});
