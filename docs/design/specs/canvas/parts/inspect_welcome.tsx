import { ScreenControls } from "../../components/controls/parts/screen_controls.js";
import { SUBJECTS } from "../../parts/subjects.js";

import {
  COMPARED_FRAMES,
  ScreenBrowse,
  type ScreenBrowseState,
} from "./browse_screen.js";
import { WelcomeChanges, type ScreenComparison } from "./changes.js";
import { CANVAS_PAGES } from "./destinations.js";
import { CANVAS_ENTRIES } from "./entries.js";
import { ScreenInspect, type ScreenInspectState } from "./inspect_screen.js";
import {
  WELCOME_INSTANCES,
  type WelcomeInstanceId,
} from "./instance_records.js";
import { WELCOME_LAYERS } from "./layer_screens.js";

/** Welcome's saved variants, in Browse's list, with Welcome shown. */
export const WELCOME_VARIANTS = [
  { label: "Welcome", current: true },
  { label: "Empty workspace" },
  { label: "Save failed" },
] as const;

/**
 * Browse for Welcome: changed on the canonical branch, in both schemes, so
 * its Changes section stands below its head, in Current unless the artboard
 * shows another mode. While the search enters a tag, the Tags row marks
 * that tag's chip.
 */
export function WelcomeBrowse({
  comparison,
  ...state
}: ScreenBrowseState & {
  /** The compare mode that the canvas shows; Current by default. */
  comparison?: ScreenComparison | undefined;
}) {
  const compares = comparison !== undefined && comparison.mode !== "current";
  return (
    <ScreenBrowse
      {...(compares ? { frames: COMPARED_FRAMES } : {})}
      {...state}
      changes={<WelcomeChanges {...comparison} />}
      entry={CANVAS_ENTRIES.welcome}
      subject="welcome"
      variants={WELCOME_VARIANTS}
    />
  );
}

/**
 * Inspect for Welcome: the Layers tree of its frames, and the Selection
 * section with the selected instance, element, or frame. The Props tab of a
 * selected frame holds Welcome's props controls.
 */
export function WelcomeInspect(state: ScreenInspectState<WelcomeInstanceId>) {
  return (
    <ScreenInspect
      {...state}
      instances={WELCOME_INSTANCES}
      layers={WELCOME_LAYERS.nodes}
      framePage={CANVAS_PAGES.frameDetail}
      props={<ScreenControls />}
      subject={{
        kind: "screen",
        source: SUBJECTS.welcome.source,
        title: CANVAS_ENTRIES.welcome.title,
      }}
    />
  );
}
