import { defineScreen } from "@mokly/mokly";

import { ViewerStandalonePlanReaderScreen } from "../../../../screens/product/viewer/standalone-screen";

export default defineScreen({
  title: "Branch · Private on the free plan, as a reader",
  description:
    "Standalone — the same private project on the free plan, read by everyone who cannot upgrade it themselves: the card says what they can do instead and offers another thread.",

  tags: ["product", "canvas", "viewer", "plan-reader"],
  render: (_props, { viewport }) => (
    <ViewerStandalonePlanReaderScreen viewport={viewport} />
  ),
});
