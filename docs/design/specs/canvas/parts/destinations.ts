import { BROWSE_PAGES } from "../browse/parts/destinations.js";
import { EXPLORER_PAGES } from "../components/parts/destinations.js";
import { ELEMENT_PAGES } from "../elements/parts/destinations.js";
import { EVIDENCE_PAGES } from "../evidence/parts/destinations.js";
import { FLOW_PAGES } from "../flows/parts/destinations.js";
import { INSTANCE_PAGES } from "../instances/parts/destinations.js";
import { KEY_PAGES } from "../keys/parts/destinations.js";
import { LAYERS_PAGES } from "../layers/parts/destinations.js";
import { LOADING_PAGES } from "../loading/parts/destinations.js";
import { OUTCOME_PAGES } from "../outcomes/parts/destinations.js";
import { PRESENCE_PAGES } from "../presence/parts/destinations.js";
import { PROPS_PAGES } from "../props/parts/destinations.js";
import { SEARCH_PAGES } from "../search/parts/destinations.js";
import { STORY_PAGES } from "../stories/parts/destinations.js";

/**
 * The stage, Browse, Inspect, Changes and added-entry artboards of the
 * Canvas viewer family. Each state kind that the family adds later keeps its
 * own pages in its folder's `parts/destinations.ts`.
 */
const STAGE_PAGES = {
  overview: "app/viewer/overview",
  zoomed: "app/viewer/stage/zoomed",
  componentSet: "app/viewer/stage/component-set",
  componentSetInspect: "app/viewer/stage/component-set/inspect",
  componentSetDefault: "app/viewer/stage/component-set/default",
  componentSetDisabled: "app/viewer/stage/component-set/disabled",
  componentSetDisabledInspect:
    "app/viewer/stage/component-set/disabled-inspect",
  componentSetToolbar: "app/viewer/stage/component-set/toolbar",
  componentSetToolbarInspect: "app/viewer/stage/component-set/toolbar-inspect",
  componentSetToolbarBrowse: "app/viewer/stage/component-set/toolbar-browse",
  componentSetToolbarSecondaryBrowse:
    "app/viewer/stage/component-set/toolbar-secondary-browse",
  componentSetPrimary: "app/viewer/stage/component-set/toolbar-primary",
  componentSetSecondary: "app/viewer/stage/component-set/toolbar-secondary",
  document: "app/viewer/stage/document",
  documentLightOnly: "app/viewer/stage/document/light-only",
  documentLoading: "app/viewer/stage/document/loading",
  documentFailed: "app/viewer/stage/document/failed",
  catalogue: "app/viewer/stage/catalogue",
  home: "app/viewer/stage/home",
  unchanged: "app/viewer/inspect/unchanged",
  selection: "app/viewer/inspect/selection",
  selectionProps: "app/viewer/inspect/selection/props",
  selectionToolbar: "app/viewer/inspect/selection/toolbar",
  selectionPrimary: "app/viewer/inspect/selection/primary",
  selectionSecondary: "app/viewer/inspect/selection/secondary",
  sections: "app/viewer/inspect/sections",
  props: "app/viewer/inspect/props",
  frameDetail: "app/viewer/inspect/props/detail",
  frames: "app/viewer/inspect/frames",
  changesCurrent: "app/viewer/changes/current",
  changesSide: "app/viewer/changes/side-by-side",
  changesOverlay: "app/viewer/changes/overlay",
  changesDifference: "app/viewer/changes/difference",
  changesSwipe: "app/viewer/changes/swipe",
  added: "app/viewer/outcomes/added",
  addedChanges: "app/viewer/outcomes/added/changes",
  addedInspect: "app/viewer/outcomes/added/inspect",
  addedInspectSheet: "app/viewer/outcomes/added/inspect-sheet",
  addedWelcome: "app/viewer/outcomes/added/welcome",
  addedToolbar: "app/viewer/outcomes/added/toolbar",
  addedPrimary: "app/viewer/outcomes/added/primary",
  addedSecondary: "app/viewer/outcomes/added/secondary",
} as const;

/**
 * The artboards of the Canvas viewer family. Canvas links stay inside the
 * family: a control opens the Canvas artboard that shows its outcome, and a
 * control without one is a picture of itself.
 */
export const CANVAS_PAGES = {
  ...STAGE_PAGES,
  ...ELEMENT_PAGES,
  ...OUTCOME_PAGES,
  ...LOADING_PAGES,
  ...SEARCH_PAGES,
  ...EXPLORER_PAGES,
  ...PROPS_PAGES,
  ...INSTANCE_PAGES,
  ...EVIDENCE_PAGES,
  ...FLOW_PAGES,
  ...BROWSE_PAGES,
  ...LAYERS_PAGES,
  ...STORY_PAGES,
  ...PRESENCE_PAGES,
  ...KEY_PAGES,
} as const;

export type CanvasDestination =
  (typeof CANVAS_PAGES)[keyof typeof CANVAS_PAGES];

/** The Changes artboards of Welcome, one for each compare mode. */
export const WELCOME_MODES = {
  current: CANVAS_PAGES.changesCurrent,
  "side-by-side": CANVAS_PAGES.changesSide,
  overlay: CANVAS_PAGES.changesOverlay,
  difference: CANVAS_PAGES.changesDifference,
  swipe: CANVAS_PAGES.changesSwipe,
} as const;
