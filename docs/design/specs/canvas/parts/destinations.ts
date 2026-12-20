import { BROWSE_PAGES } from "../browse/parts/destinations.js";
import { EXPLORER_PAGES } from "../components/parts/destinations.js";
import { ELEMENT_PAGES } from "../elements/parts/destinations.js";
import { EVIDENCE_PAGES } from "../evidence/parts/destinations.js";
import { FLOW_PAGES } from "../flows/parts/destinations.js";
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
  overview: "viewer-design/canvas/overview",
  zoomed: "viewer-design/canvas/stage/zoomed",
  componentSet: "viewer-design/canvas/stage/component-set",
  componentSetInspect: "viewer-design/canvas/stage/component-set/inspect",
  componentSetDefault: "viewer-design/canvas/stage/component-set/default",
  componentSetDisabled: "viewer-design/canvas/stage/component-set/disabled",
  componentSetDisabledInspect:
    "viewer-design/canvas/stage/component-set/disabled-inspect",
  componentSetToolbar: "viewer-design/canvas/stage/component-set/toolbar",
  componentSetToolbarInspect:
    "viewer-design/canvas/stage/component-set/toolbar-inspect",
  componentSetToolbarBrowse:
    "viewer-design/canvas/stage/component-set/toolbar-browse",
  componentSetToolbarSecondaryBrowse:
    "viewer-design/canvas/stage/component-set/toolbar-secondary-browse",
  componentSetPrimary:
    "viewer-design/canvas/stage/component-set/toolbar-primary",
  componentSetSecondary:
    "viewer-design/canvas/stage/component-set/toolbar-secondary",
  document: "viewer-design/canvas/stage/document",
  documentLightOnly: "viewer-design/canvas/stage/document/light-only",
  documentLoading: "viewer-design/canvas/stage/document/loading",
  documentFailed: "viewer-design/canvas/stage/document/failed",
  catalogue: "viewer-design/canvas/stage/catalogue",
  home: "viewer-design/canvas/stage/home",
  unchanged: "viewer-design/canvas/inspect/unchanged",
  selection: "viewer-design/canvas/inspect/selection",
  selectionToolbar: "viewer-design/canvas/inspect/selection/toolbar",
  selectionPrimary: "viewer-design/canvas/inspect/selection/primary",
  selectionSecondary: "viewer-design/canvas/inspect/selection/secondary",
  sections: "viewer-design/canvas/inspect/sections",
  props: "viewer-design/canvas/inspect/props",
  frames: "viewer-design/canvas/inspect/frames",
  changesCurrent: "viewer-design/canvas/changes/current",
  changesSide: "viewer-design/canvas/changes/side-by-side",
  changesOverlay: "viewer-design/canvas/changes/overlay",
  changesDifference: "viewer-design/canvas/changes/difference",
  changesSwipe: "viewer-design/canvas/changes/swipe",
  added: "viewer-design/canvas/outcomes/added",
  addedChanges: "viewer-design/canvas/outcomes/added/changes",
  addedInspect: "viewer-design/canvas/outcomes/added/inspect",
  addedInspectSheet: "viewer-design/canvas/outcomes/added/inspect-sheet",
  addedWelcome: "viewer-design/canvas/outcomes/added/welcome",
  addedToolbar: "viewer-design/canvas/outcomes/added/toolbar",
  addedPrimary: "viewer-design/canvas/outcomes/added/primary",
  addedSecondary: "viewer-design/canvas/outcomes/added/secondary",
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
