import { NoPropsPanel } from "../../components/controls/parts/limits.js";

import { ScreenBrowse, type ScreenBrowseState } from "./browse_screen.js";
import { CANVAS_ENTRIES } from "./entries.js";
import { ScreenInspect, type ScreenInspectState } from "./inspect_screen.js";
import {
  DETAILS_INSTANCES,
  type DetailsInstanceId,
} from "./instance_records.js";
import { DETAILS_LAYERS } from "./layer_screens.js";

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
      variants={[{ label: "Details", current: true }]}
    />
  );
}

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
      props={{ body: <NoPropsPanel /> }}
    />
  );
}
