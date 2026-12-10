import type { ArtboardViewport } from "../../../parts/artboards.js";
import { COMPONENT_NAVIGATION } from "../../../parts/component_nav_data.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { ActionBrowse, ToolbarBrowse } from "../../parts/inspect_sets.js";
import {
  TOOLBAR_INSTANCES,
  type ToolbarInstanceId,
} from "../../parts/instance_records.js";
import { useChosenFrame } from "../../parts/picked_frames.js";
import { ActionInspect, ToolbarInspect } from "../../parts/set_inspect.js";
import {
  TOOLBAR_VIEW,
  actionSetFrames,
  frameOf,
  toolbarSetFrames,
} from "../../parts/set_sketches.js";
import { VariantSetArtboard } from "../../parts/set_stage.js";
import { SET_FITS } from "../../parts/sketches.js";
import {
  CHOSEN_PAIRS,
  SET_PAIRS,
  type ChosenActionVariant,
  type TabPair,
} from "../../parts/tab_pairs.js";

/**
 * A drawn state of the Action's set: Browse with nothing chosen, Default
 * chosen, or Disabled chosen, or Inspect with nothing selected or with
 * Disabled's frame selected. Default chosen on Inspect is the Props family's.
 */
type ActionSetState =
  | { tab: "browse"; chosen?: ChosenActionVariant | undefined }
  | { tab: "inspect"; chosen?: "disabled" | undefined };

/** The artboard of each drawn state of the Action's set, from its pair. */
function actionPage(state: ActionSetState) {
  const pair =
    state.chosen === undefined
      ? SET_PAIRS.action
      : CHOSEN_PAIRS.serve[state.chosen];
  return pair[state.tab];
}

/**
 * The Action component opened as its variant set: its own example, then
 * Default, Disabled, and Secondary, each in Light and Dark. A variant chosen
 * in Variants selects its Light frame, and on a phone its frame of the
 * appearance's scheme, which the frame picker shows. Browse checks the
 * chosen variant; Inspect lists the selected frame's page, else the set's
 * first frame's. On a phone, the open sheet shows the tab's body once a
 * variant is chosen or Inspect shows.
 */
export function ActionSet({
  viewport,
  ...state
}: ActionSetState & { viewport: ArtboardViewport }) {
  const frames = actionSetFrames();
  const chosenFrame = useChosenFrame(
    frames,
    state.chosen ?? "default",
    viewport,
  );
  const frame = state.chosen === undefined ? undefined : chosenFrame;
  const first = frameOf(frames, `${CANVAS_ENTRIES.action.slug}-light`);
  return (
    <VariantSetArtboard
      catalogue={{ filter: "all", activeKey: COMPONENT_NAVIGATION.action.id }}
      design={actionPage(state)}
      entry={CANVAS_ENTRIES.action}
      fit={SET_FITS.action}
      frames={frames}
      panel={
        state.tab === "browse" ? (
          <ActionBrowse chosen={state.chosen} />
        ) : (
          <ActionInspect disabled={frame} first={first} />
        )
      }
      selection={frame === undefined ? undefined : { frame }}
      sheet={
        frame !== undefined || state.tab === "inspect" ? "panel" : undefined
      }
      tab={state.tab}
      viewport={viewport}
    />
  );
}

/**
 * The pair of each drawn state of the Toolbar's set: nothing selected, or
 * one of its Actions selected, which Browse keeps without drawing it.
 */
const TOOLBAR_PAIRS = {
  none: SET_PAIRS.toolbar,
  primary: SET_PAIRS.toolbarPrimary,
  secondary: SET_PAIRS.toolbarSecondary,
} as const satisfies Record<ToolbarInstanceId | "none", TabPair>;

/** The artboard of each drawn state of the Toolbar's set, from its pair. */
function toolbarPage(
  tab: "browse" | "inspect",
  selected: ToolbarInstanceId | undefined,
) {
  return TOOLBAR_PAIRS[selected ?? "none"][tab];
}

/**
 * The Toolbar, a composed component, opened as its variant set: its own
 * example, then Default, each in Light and Dark. With one of its Actions
 * selected on the Toolbar · Light frame, the set's first frame, Inspect's
 * Layers tree marks the Action's row, the details open at the Selection
 * section, and on a phone the frame shows the selection and the pill above
 * the dock names it, so a Dark phone keeps the selection on Toolbar · Light.
 * Browse keeps that selection without drawing it: no outline, no lit label,
 * and no pill, while Variants checks the Toolbar itself in the open sheet of
 * a phone. With nothing selected, a phone's open sheet shows Inspect.
 */
export function ToolbarSet({
  selected,
  tab,
  viewport,
}: {
  selected?: ToolbarInstanceId | undefined;
  tab: "browse" | "inspect";
  viewport: ArtboardViewport;
}) {
  const frames = toolbarSetFrames();
  const instance =
    selected === undefined ? undefined : TOOLBAR_INSTANCES[selected];
  const design = toolbarPage(tab, selected);
  const kept = tab === "browse" && instance !== undefined;
  return (
    <VariantSetArtboard
      catalogue={{ filter: "all", activeKey: COMPONENT_NAVIGATION.toolbar.id }}
      design={design}
      entry={CANVAS_ENTRIES.toolbar}
      fit={SET_FITS.toolbar}
      frames={frames}
      panel={
        tab === "browse" ? (
          <ToolbarBrowse chosen={kept ? "own" : undefined} />
        ) : (
          <ToolbarInspect
            design={design}
            first={frameOf(frames, `${CANVAS_ENTRIES.toolbar.slug}-light`)}
            selected={selected}
          />
        )
      }
      selection={instance === undefined ? undefined : { instance }}
      sheet={kept || (tab === "inspect" && !instance) ? "panel" : undefined}
      tab={tab}
      view={TOOLBAR_VIEW}
      viewport={viewport}
    />
  );
}
