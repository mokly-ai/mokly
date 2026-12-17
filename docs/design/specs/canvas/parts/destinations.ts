import { BROWSE_PAGES } from "../browse/parts/destinations.js";
import { EXPLORER_PAGES } from "../components/parts/destinations.js";
import { ELEMENT_PAGES } from "../elements/parts/destinations.js";
import { EVIDENCE_PAGES } from "../evidence/parts/destinations.js";
import { FLOW_PAGES } from "../flows/parts/destinations.js";
import { LAYERS_PAGES } from "../layers/parts/destinations.js";
import { LINK_CLICK_PAGES } from "../link-click/parts/destinations.js";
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
  overview: "design/canvas/overview",
  zoomed: "design/canvas/stage/zoomed",
  componentSet: "design/canvas/stage/component-set",
  componentSetInspect: "design/canvas/stage/component-set/inspect",
  componentSetDefault: "design/canvas/stage/component-set/default",
  componentSetDisabled: "design/canvas/stage/component-set/disabled",
  componentSetDisabledInspect:
    "design/canvas/stage/component-set/disabled-inspect",
  componentSetToolbar: "design/canvas/stage/component-set/toolbar",
  componentSetToolbarInspect:
    "design/canvas/stage/component-set/toolbar-inspect",
  componentSetToolbarBrowse: "design/canvas/stage/component-set/toolbar-browse",
  componentSetToolbarSecondaryBrowse:
    "design/canvas/stage/component-set/toolbar-secondary-browse",
  componentSetPrimary: "design/canvas/stage/component-set/toolbar-primary",
  componentSetSecondary: "design/canvas/stage/component-set/toolbar-secondary",
  document: "design/canvas/stage/document",
  documentLightOnly: "design/canvas/stage/document/light-only",
  documentLoading: "design/canvas/stage/document/loading",
  documentFailed: "design/canvas/stage/document/failed",
  catalogue: "design/canvas/stage/catalogue",
  home: "design/canvas/stage/home",
  unchanged: "design/canvas/inspect/unchanged",
  selection: "design/canvas/inspect/selection",
  selectionToolbar: "design/canvas/inspect/selection/toolbar",
  selectionPrimary: "design/canvas/inspect/selection/primary",
  selectionSecondary: "design/canvas/inspect/selection/secondary",
  sections: "design/canvas/inspect/sections",
  props: "design/canvas/inspect/props",
  frames: "design/canvas/inspect/frames",
  changesCurrent: "design/canvas/changes/current",
  changesSide: "design/canvas/changes/side-by-side",
  changesOverlay: "design/canvas/changes/overlay",
  changesDifference: "design/canvas/changes/difference",
  changesSwipe: "design/canvas/changes/swipe",
  added: "design/canvas/outcomes/added",
  addedChanges: "design/canvas/outcomes/added/changes",
  addedInspect: "design/canvas/outcomes/added/inspect",
  addedInspectSheet: "design/canvas/outcomes/added/inspect-sheet",
  addedWelcome: "design/canvas/outcomes/added/welcome",
  addedToolbar: "design/canvas/outcomes/added/toolbar",
  addedPrimary: "design/canvas/outcomes/added/primary",
  addedSecondary: "design/canvas/outcomes/added/secondary",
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
  ...EVIDENCE_PAGES,
  ...FLOW_PAGES,
  ...BROWSE_PAGES,
  ...LAYERS_PAGES,
  ...STORY_PAGES,
  ...PRESENCE_PAGES,
  ...LINK_CLICK_PAGES,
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
