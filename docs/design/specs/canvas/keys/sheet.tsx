import { defineScreen } from "@mokly/mokly";

import { artboardStates } from "../../parts/artboards.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { WelcomeOverview } from "../parts/welcome_overview.js";

import { KEY_PAGES } from "./parts/destinations.js";

/**
 * The key sheet over the overview, with Single-key shortcuts on, as by
 * default, or off, as the browser remembers after a reader turns it off.
 */
function sheetBoards(singleKeys: boolean) {
  const design = singleKeys ? KEY_PAGES.keySheet : KEY_PAGES.keySheetOff;
  const keys = { singleKeys };
  return {
    desktop: <WelcomeOverview design={design} keys={keys} viewport="desktop" />,
    mobile: <WelcomeOverview design={design} keys={keys} viewport="mobile" />,
  };
}

export const canvasKeySheetScreen = defineScreen({
  ...canvasDesignMetadata,
  relatedDocs: [
    ...canvasDesignMetadata.relatedDocs,
    "docs/protocol/mokly-shell-canvas-stage.md",
  ],
  description:
    "The key sheet, which `?` and the Keyboard shortcuts button open: every key of the shell by group, with the Single-key shortcuts switch, on by default. With the switch off, each single-character key dims, and the keys with ⌘ or Ctrl, Escape, Enter, F6 and Space stay on. The switch acts in the artboard. Below the shell's breakpoint the sheet is a bottom sheet with one column.",
  ...artboardStates(
    {
      state: "default",
      title: "Single-key shortcuts on",
      ...sheetBoards(true),
    },
    [{ slug: "off", title: "Single-key shortcuts off", ...sheetBoards(false) }],
  ),
  slug: "sheet",
  title: "Key sheet",
});
