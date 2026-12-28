import { NoPropsPanel } from "../../components/controls/parts/limits.js";
import { SUBJECTS } from "../../parts/subjects.js";

import { ScreenBrowse, type ScreenBrowseState } from "./browse_screen.js";
import { CANVAS_PAGES } from "./destinations.js";
import { CANVAS_ENTRIES } from "./entries.js";
import { ScreenInspect, type ScreenInspectState } from "./inspect_screen.js";
import type { FrameSubject } from "./inspect_selection.js";
import {
  DETAILS_INSTANCES,
  type DetailsInstanceId,
} from "./instance_records.js";
import { DETAILS_LAYERS } from "./layer_screens.js";

/** Details alone in Browse's list, because it has no saved variant. */
export const DETAILS_VARIANTS = [{ label: "Details", current: true }] as const;

/**
 * Browse for Details, which the canonical branch added: a screen in both
 * schemes with no saved variant, which renders the Action and the Toolbar,
 * so Highlight components is available.
 */
export function DetailsBrowse(state: ScreenBrowseState) {
  return (
    <ScreenBrowse
      {...state}
      entry={CANVAS_ENTRIES.details}
      subject="details"
      variants={DETAILS_VARIANTS}
    />
  );
}

/** Details, as the details of a selected frame name it. */
export const DETAILS_SUBJECT: FrameSubject = {
  kind: "screen",
  source: SUBJECTS.details.source,
  title: CANVAS_ENTRIES.details.title,
};

/**
 * Inspect for Details: a screen with no props, whose Layers tree selects
 * each of its instances, as Welcome's does.
 */
export function DetailsInspect(state: ScreenInspectState<DetailsInstanceId>) {
  return (
    <ScreenInspect
      {...state}
      instances={DETAILS_INSTANCES}
      layers={DETAILS_LAYERS.nodes}
      framePage={CANVAS_PAGES.propsNoProps}
      props={<NoPropsPanel />}
      subject={DETAILS_SUBJECT}
    />
  );
}
