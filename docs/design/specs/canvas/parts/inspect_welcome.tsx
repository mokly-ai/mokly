import { ScreenControls } from "../../components/controls/parts/screen_controls.js";

import { ScreenBrowse, type ScreenBrowseState } from "./browse_screen.js";
import { CANVAS_ENTRIES } from "./entries.js";
import { ScreenInspect, type ScreenInspectState } from "./inspect_screen.js";
import {
  WELCOME_INSTANCES,
  type WelcomeInstanceId,
} from "./instance_records.js";
import { WELCOME_LAYERS } from "./layer_screens.js";

/** Welcome's saved variants, in Browse's list, with Welcome shown. */
const VARIANTS = [
  { label: "Welcome", current: true },
  { label: "Empty workspace" },
  { label: "Save failed" },
] as const;

/**
 * Browse for Welcome: changed on the canonical branch, in both schemes.
 * While the search enters a tag, the Tags row marks that tag's chip.
 */
export function WelcomeBrowse(state: ScreenBrowseState) {
  return (
    <ScreenBrowse
      {...state}
      entry={CANVAS_ENTRIES.welcome}
      subject="welcome"
      variants={VARIANTS}
    />
  );
}

/**
 * Inspect for Welcome: the Layers tree of the frame that holds the
 * selection, the Selection section with the selected instance or element,
 * and the folded sections that hold Welcome's props controls and its usage.
 */
export function WelcomeInspect(state: ScreenInspectState<WelcomeInstanceId>) {
  return (
    <ScreenInspect
      {...state}
      instances={WELCOME_INSTANCES}
      layers={WELCOME_LAYERS.nodes}
      props={{ count: 1, body: <ScreenControls /> }}
    />
  );
}
