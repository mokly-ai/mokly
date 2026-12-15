import { CANVAS_PAGES as C, type CanvasDestination } from "./destinations.js";

/**
 * One state of an entry that both tabs draw: its artboard on Browse and its
 * artboard on Inspect. Each artboard's tab opens the other, and a Variants
 * row that chooses the state opens its Browse artboard.
 */
export interface TabPair {
  browse: CanvasDestination;
  inspect: CanvasDestination;
}

/**
 * Welcome at 100% with Highlight components on, nothing selected: the
 * highlight stays on in either tab.
 */
export const HIGHLIGHT_PAIR = {
  browse: C.browseHighlight,
  inspect: C.layersHighlight,
} as const satisfies TabPair;

/** A saved variant of the Action that a reader chooses in Variants. */
export type ChosenActionVariant = "default" | "disabled";

/**
 * The states of the variant sets on both tabs: the Action's and the
 * Toolbar's set with nothing selected, and each of the Toolbar's Actions
 * selected on its own example's frame, which Browse keeps without drawing.
 */
export const SET_PAIRS = {
  action: { browse: C.componentSet, inspect: C.componentSetInspect },
  toolbar: {
    browse: C.componentSetToolbar,
    inspect: C.componentSetToolbarInspect,
  },
  toolbarPrimary: {
    browse: C.componentSetToolbarBrowse,
    inspect: C.componentSetPrimary,
  },
  toolbarSecondary: {
    browse: C.componentSetToolbarSecondaryBrowse,
    inspect: C.componentSetSecondary,
  },
} as const satisfies Record<string, TabPair>;

/**
 * Each saved variant of the Action chosen, in Serve, where Props edits it,
 * and in a static build, where Props reads its saved props. The tabs and
 * Variants of a static build's states open only states of a static build.
 */
export const CHOSEN_PAIRS = {
  serve: {
    default: { browse: C.componentSetDefault, inspect: C.propsEditing },
    disabled: {
      browse: C.componentSetDisabled,
      inspect: C.componentSetDisabledInspect,
    },
  },
  published: {
    default: { browse: C.propsPublishedBrowse, inspect: C.propsPublished },
    disabled: {
      browse: C.propsPublishedDisabledBrowse,
      inspect: C.propsPublishedDisabled,
    },
  },
} as const satisfies Record<
  "published" | "serve",
  Record<ChosenActionVariant, TabPair>
>;

/** A build of the catalogue: Serve, or a static build. */
export type CatalogueBuild = keyof typeof CHOSEN_PAIRS;

/** The tab of a pair's Browse artboard, which opens its Inspect artboard. */
export function inspectOf(pair: TabPair): { inspectTab: CanvasDestination } {
  return { inspectTab: pair.inspect };
}

/** The tab of a pair's Inspect artboard, which opens its Browse artboard. */
export function browseOf(pair: TabPair): { browseTab: CanvasDestination } {
  return { browseTab: pair.browse };
}
