import { defineScreen } from "@mokly/mokly";

import { artboards } from "../../parts/artboards.js";
import { WelcomeChangesArtboard } from "../parts/changes_stage.js";
import { canvasChangesMetadata } from "../parts/metadata.js";

export const canvasChangesCurrentScreen = defineScreen({
  ...canvasChangesMetadata,
  description:
    "Welcome on the Changes tab in Current: the frames show the current version, and the right panel shows the change's place among the branch's eleven changes, what it compares, the compare modes, and the comparison details. Mokly Cloud adds its check between the stepper and Compared; the open-source panel leaves that place empty. On a phone, the Changes sheet is open with the same tabs, stepper, and modes. The stepper follows the order of the catalogue's Changes filter.",
  ...artboards({
    desktop: <WelcomeChangesArtboard mode="current" viewport="desktop" />,
    mobile: <WelcomeChangesArtboard mode="current" viewport="mobile" />,
  }),
  slug: "current",
  title: "Current",
});
