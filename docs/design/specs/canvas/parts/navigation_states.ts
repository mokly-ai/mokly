import type { NavigationState } from "../../parts/navigation_states.js";
import { BROWSE_NAVIGATION_STATES } from "../browse/parts/navigation.js";
import { EXPLORER_NAVIGATION_STATES } from "../components/parts/navigation.js";
import { ELEMENT_NAVIGATION_STATES } from "../elements/parts/navigation.js";
import { EVIDENCE_NAVIGATION_STATES } from "../evidence/parts/navigation.js";
import { FLOW_NAVIGATION_STATES } from "../flows/parts/navigation.js";
import { INSTANCE_NAVIGATION_STATES } from "../instances/parts/navigation.js";
import { KEY_NAVIGATION_STATES } from "../keys/parts/navigation.js";
import { LAYERS_NAVIGATION_STATES } from "../layers/parts/navigation.js";
import { LOADING_NAVIGATION_STATES } from "../loading/parts/navigation.js";
import { OUTCOME_NAVIGATION_STATES } from "../outcomes/parts/navigation.js";
import { PRESENCE_NAVIGATION_STATES } from "../presence/parts/navigation.js";
import { PROPS_NAVIGATION_STATES } from "../props/parts/navigation.js";
import { SEARCH_NAVIGATION_STATES } from "../search/parts/navigation.js";
import { TAG_FILTERS } from "../search/parts/tags.js";
import { STORY_NAVIGATION_STATES } from "../stories/parts/navigation.js";

import { CANVAS_PAGES as C, type CanvasDestination } from "./destinations.js";
import {
  CHOSEN_PAIRS,
  SET_PAIRS,
  browseOf,
  inspectOf,
  type TabPair,
} from "./tab_pairs.js";

/**
 * The authored transitions of a Canvas artboard's own controls. Each names
 * the Canvas artboard that shows the control's outcome; an absent one leaves
 * the control a picture of itself.
 */
export interface CanvasTransitions {
  /**
   * The artboard that the right panel's Browse tab opens from Inspect or
   * Changes: the entry in Browse, with the selection of a frame kept.
   */
  browseTab?: CanvasDestination;
  /**
   * The artboard that the right panel's Inspect tab opens from Browse or
   * Changes: the entry in Inspect, with the selection kept.
   */
  inspectTab?: CanvasDestination;
  /**
   * The artboard that the right panel's Changes tab opens from Browse or
   * Inspect: the entry's Changes artboard, where one shows the entry.
   */
  changesTab?: CanvasDestination;
  /** The zoom pill's `+` and `−`. */
  zoomIn?: CanvasDestination;
  zoomOut?: CanvasDestination;
  /** The zoom level, which zooms to 100%. */
  actualSize?: CanvasDestination;
  /** Fit: the stage refitted around the shown frames. */
  fit?: CanvasDestination;
  /** The Keyboard shortcuts button, which opens the key sheet. */
  keys?: CanvasDestination;
  /**
   * The close control of the sheet that a compact artboard shows open, or of
   * the key sheet.
   */
  close?: CanvasDestination;
  /**
   * The dock's Catalogue, which opens the catalogue sheet. Without it the
   * dock opens the sheet of the Changes filter.
   */
  catalogueSheet?: CanvasDestination;
  /**
   * The dock's current tab, and the selection pill above the dock, which
   * open the right panel as a sheet.
   */
  panelSheet?: CanvasDestination;
}

/**
 * The Welcome stage fits its frames on the overview; Zoom in and the zoom
 * level open it at 100%.
 */
const welcome = {
  zoomIn: C.zoomed,
  actualSize: C.zoomed,
  fit: C.overview,
} as const;

/**
 * Welcome's tabs from any state: Browse opens the overview, Inspect opens
 * Welcome's Layers tree at its default depth with nothing selected, and
 * Changes opens its Changes in Current. A tab keeps the catalogue's filter;
 * the artboards of another filter keep their own transitions.
 */
const tabs = {
  browseTab: C.overview,
  inspectTab: C.layersDefault,
  changesTab: C.changesCurrent,
} as const;

/** Welcome's tabs from a state that the Changes filter opened. */
const changes = { changesTab: C.changesCurrent } as const;

/**
 * A Changes artboard of Welcome: its Browse tab returns to the overview,
 * where the catalogue lists All, its Inspect tab opens Welcome's Layers
 * tree, and Fit refits the artboard's own frames.
 */
const welcomeMode = (fit: CanvasDestination) => ({
  canvas: { browseTab: C.overview, inspectTab: C.layersDefault, fit },
});

/**
 * A variant set fits at full size, so Fit keeps its state, selection and
 * all, and a tab opens the set in the same state on that tab.
 */
const fitted = (
  fit: CanvasDestination,
  tab: Pick<CanvasTransitions, "browseTab" | "inspectTab"> = {},
) => ({ canvas: { ...tab, fit } });

/**
 * The two artboards of a state of a variant set: each keeps its fitted
 * zoom, and its other tab opens the other. On Browse, the set keeps a
 * selection on a frame without drawing it.
 */
const fittedPair = (pair: TabPair) => ({
  browse: fitted(pair.browse, inspectOf(pair)),
  inspect: fitted(pair.inspect, browseOf(pair)),
});

const ACTION = fittedPair(SET_PAIRS.action);
const TOOLBAR = fittedPair(SET_PAIRS.toolbar);
const PRIMARY = fittedPair(SET_PAIRS.toolbarPrimary);
const SECONDARY = fittedPair(SET_PAIRS.toolbarSecondary);
const DISABLED = fittedPair(CHOSEN_PAIRS.serve.disabled);

/**
 * A selection on Details zooms its phone frame: Browse opens Details in
 * Browse, and Changes opens its own.
 */
const detailsSelection = {
  canvas: { browseTab: C.added, changesTab: C.addedChanges },
} as const;

/**
 * Canonical states of the Canvas artboards. The catalogue filter of a
 * Welcome artboard opens the Changes filter, which keeps Welcome selected.
 * While an instance of a screen is selected, the canvas is zoomed onto it,
 * and no artboard shows another zoom with the selection, so the zoom
 * controls are pictures there; the panel sheet with Welcome's selection is
 * the sections state, and Browse keeps that selection without drawing it. A
 * selected frame of a screen keeps the fitted zoom too, and only its open
 * sheet is drawn, so its close is a picture. A
 * variant set keeps its fitted zoom with a selection. No artboard shows a
 * variant set's selection with its sheet closed, so the open sheet's close
 * is a picture there. No artboard that a link may open shows Inspect of
 * Profile with nothing selected, so its tab is a picture. Inspect with
 * nothing selected closes its phone sheet onto the same Inspect with the
 * sheet closed, for Welcome and Details, and each dock opens the sheet
 * again.
 * The overview's search is closed: its toggle opens the empty search, and its
 * Tags row's chips open their filters. Its dock opens the catalogue sheet in
 * All, whose toggle opens the same search.
 */
export const CANVAS_NAVIGATION_STATES = {
  ...ELEMENT_NAVIGATION_STATES,
  ...OUTCOME_NAVIGATION_STATES,
  ...LOADING_NAVIGATION_STATES,
  ...SEARCH_NAVIGATION_STATES,
  ...EXPLORER_NAVIGATION_STATES,
  ...PROPS_NAVIGATION_STATES,
  ...INSTANCE_NAVIGATION_STATES,
  ...EVIDENCE_NAVIGATION_STATES,
  ...FLOW_NAVIGATION_STATES,
  ...BROWSE_NAVIGATION_STATES,
  ...LAYERS_NAVIGATION_STATES,
  ...STORY_NAVIGATION_STATES,
  ...PRESENCE_NAVIGATION_STATES,
  ...KEY_NAVIGATION_STATES,
  [C.overview]: {
    changes: C.catalogue,
    search: C.searchField,
    tags: { active: null, picker: false, artboards: TAG_FILTERS },
    canvas: {
      ...welcome,
      ...tabs,
      catalogueSheet: C.searchClosed,
      keys: C.keySheet,
    },
  },
  [C.zoomed]: {
    changes: C.catalogue,
    canvas: { fit: C.overview, ...tabs },
  },
  [C.componentSet]: ACTION.browse,
  [C.componentSetInspect]: ACTION.inspect,
  [C.componentSetDefault]: fitted(
    C.componentSetDefault,
    inspectOf(CHOSEN_PAIRS.serve.default),
  ),
  [C.componentSetDisabled]: DISABLED.browse,
  [C.componentSetDisabledInspect]: DISABLED.inspect,
  [C.componentSetToolbar]: TOOLBAR.browse,
  [C.componentSetToolbarInspect]: TOOLBAR.inspect,
  [C.componentSetToolbarBrowse]: PRIMARY.browse,
  [C.componentSetPrimary]: PRIMARY.inspect,
  [C.componentSetToolbarSecondaryBrowse]: SECONDARY.browse,
  [C.componentSetSecondary]: SECONDARY.inspect,
  [C.document]: { canvas: { fit: C.document } },
  // A branch of its own: only Fit opens an artboard of its story.
  [C.documentLightOnly]: { canvas: { fit: C.documentLightOnly } },
  // While the detail loads, the canvas holds the reading frame; after a
  // failure, it holds no section to fit.
  [C.documentLoading]: { canvas: { fit: C.documentLoading } },
  [C.documentFailed]: {},
  [C.catalogue]: {
    all: C.overview,
    canvas: { fit: C.catalogue, close: C.overview, ...changes },
  },
  [C.home]: {},
  [C.unchanged]: { canvas: { fit: C.unchanged, panelSheet: C.unchanged } },
  [C.selection]: {
    changes: C.catalogue,
    canvas: { panelSheet: C.sections, ...tabs, browseTab: C.browseSelection },
  },
  [C.selectionToolbar]: { changes: C.catalogue, canvas: tabs },
  [C.selectionPrimary]: { changes: C.catalogue, canvas: tabs },
  [C.selectionSecondary]: { changes: C.catalogue, canvas: tabs },
  [C.sections]: {
    changes: C.catalogue,
    canvas: { close: C.selection, ...tabs, browseTab: C.browseSelection },
  },
  [C.selectionProps]: {
    changes: C.catalogue,
    canvas: { close: C.selection, ...tabs, browseTab: C.browseSelection },
  },
  [C.props]: {
    changes: C.catalogue,
    canvas: { ...tabs, fit: C.props },
  },
  [C.frameDetail]: {
    changes: C.catalogue,
    canvas: { ...tabs, fit: C.frameDetail },
  },
  [C.frames]: {
    changes: C.catalogue,
    canvas: { fit: C.frames, ...tabs },
  },
  [C.changesCurrent]: welcomeMode(C.changesCurrent),
  [C.changesSide]: welcomeMode(C.changesSide),
  [C.changesOverlay]: welcomeMode(C.changesOverlay),
  [C.changesDifference]: welcomeMode(C.changesDifference),
  [C.changesSwipe]: welcomeMode(C.changesSwipe),
  [C.added]: {
    canvas: {
      inspectTab: C.addedInspect,
      changesTab: C.addedChanges,
      fit: C.added,
    },
  },
  [C.addedChanges]: {
    canvas: {
      browseTab: C.added,
      inspectTab: C.addedInspect,
      fit: C.addedChanges,
    },
  },
  [C.addedInspect]: {
    canvas: {
      browseTab: C.added,
      changesTab: C.addedChanges,
      fit: C.addedInspect,
      panelSheet: C.addedInspectSheet,
    },
  },
  [C.addedInspectSheet]: {
    canvas: {
      browseTab: C.added,
      changesTab: C.addedChanges,
      fit: C.addedInspectSheet,
      close: C.addedInspect,
    },
  },
  [C.addedWelcome]: detailsSelection,
  [C.addedToolbar]: detailsSelection,
  [C.addedPrimary]: detailsSelection,
  [C.addedSecondary]: detailsSelection,
} satisfies Record<CanvasDestination, NavigationState>;
