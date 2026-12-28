import { COMPONENT_NAVIGATION } from "../../../parts/component_nav_data.js";
import type { NavNode } from "../../../parts/nav.js";
import { REMOVED_SCREEN_RECORDS } from "../../outcomes/parts/removed_entries.js";
import type { CatalogueView } from "../../parts/catalogue.js";
import type { CanvasChange } from "../../parts/change_steps.js";
import { COMPONENT_IDENTITIES } from "../../parts/component_identity.js";
import type { CanvasDestination } from "../../parts/destinations.js";
import { CANVAS_ENTRIES, type CanvasEntry } from "../../parts/entries.js";
import { CANVAS_ALL_ROWS, retarget } from "../../parts/nav_rows.js";
import { SET_FITS, type SetFit } from "../../parts/sketches.js";

import { EXPLORER_PAGES as E } from "./destinations.js";

/*
 * The three branches that the Component explorer artboards depict beside the
 * canonical one. On the Action branch, the Action's render changed the
 * corner radius and the padding of its button, so the Action and its three
 * saved variants each changed: four Changes rows. Welcome and Details render
 * the Action, so the change affects them, but they stay outside Changes. On
 * the direct-change branch, the Action changed in the same way, and Welcome
 * also changed the label that it gives its own Action, so Welcome keeps a
 * Changes row of its own: five Changes rows. On the removal branch, the
 * Action's saved variant Compact was removed, and so was Farewell, a screen
 * that rendered the Action: two Changes rows. Each branch is a story of its
 * own, so a catalogue row opens only an artboard of its story, and every
 * other row is a picture.
 */

const { action: ACTION } = COMPONENT_IDENTITIES;

/** The Action's saved variant Default on the Action branch, which changed. */
export const CHANGED_DEFAULT: CanvasEntry = {
  title: ACTION.title,
  slug: "action",
  path: `${ACTION.path}/default`,
  kind: "component",
  status: "changed",
  inspectable: true,
};

/**
 * The Action's saved variant Compact, which the removal branch removed. Its
 * Inspect keeps its saved props and its usage.
 */
export const REMOVED_COMPACT: CanvasEntry = {
  title: ACTION.title,
  slug: "action",
  path: `${ACTION.path}/compact`,
  kind: "component",
  status: "removed",
  inspectable: true,
};

/**
 * Welcome and Details on the Action branch: unmodified and outside Changes,
 * yet their comparison is eligible, because the changed Action renders in
 * them, so their Browse has a Changes section, while they have no change
 * stepper.
 */
export const AFFECTED_ENTRIES = {
  welcome: { ...CANVAS_ENTRIES.welcome, status: undefined },
  details: { ...CANVAS_ENTRIES.details, status: undefined },
} as const satisfies Record<string, CanvasEntry>;

/** The key of a row of the Action's saved variants, by its slug. */
const variantKey = (slug: string) =>
  `${COMPONENT_NAVIGATION.action.id}/${slug}`;

/** The keys of the rows that the explorer artboards select. */
export const EXPLORER_KEYS = {
  action: COMPONENT_NAVIGATION.action.id,
  default: variantKey("default"),
  disabled: variantKey("disabled"),
  secondary: variantKey("secondary"),
  compact: variantKey("compact"),
  farewell: REMOVED_SCREEN_RECORDS.farewell.key,
} as const;

/** Example's folder, which holds its screens and its Components library. */
const EXAMPLE_ROW: NavNode = {
  key: "example",
  depth: 0,
  kind: "folder",
  label: "Example",
  open: true,
};

/** Example's Components folder over the Action's row, in the Changes filter. */
const ACTION_ROWS: readonly NavNode[] = [
  {
    key: "example-components",
    depth: 1,
    kind: "folder",
    label: "Components",
    open: true,
  },
  {
    key: COMPONENT_NAVIGATION.action.id,
    changed: true,
    depth: 2,
    kind: "component",
    label: ACTION.title,
  },
];

/** One of the Action's saved variants under its row. */
function variantRow(slug: string, label: string, changed: boolean): NavNode {
  return {
    key: variantKey(slug),
    ...(changed ? { changed } : {}),
    depth: 3,
    kind: "variant",
    label,
  };
}

/** The Action's three saved variants under its row, each changed. */
const CHANGED_VARIANT_ROWS: readonly NavNode[] = [
  variantRow("default", "Default", true),
  variantRow("disabled", "Disabled", true),
  variantRow("secondary", "Secondary", true),
];

/**
 * The Action branch in the Changes filter: the Action and its three saved
 * variants, each changed.
 */
const ACTION_BRANCH_ROWS: readonly NavNode[] = [
  EXAMPLE_ROW,
  ...ACTION_ROWS,
  ...CHANGED_VARIANT_ROWS,
];

/**
 * The direct-change branch in the Changes filter: Welcome under Example's
 * Screens, then the Action and its three saved variants, each changed.
 */
const DIRECT_BRANCH_ROWS: readonly NavNode[] = [
  EXAMPLE_ROW,
  { key: "screens", depth: 1, kind: "folder", label: "Screens", open: true },
  { key: "welcome", changed: true, depth: 2, kind: "screen", label: "Welcome" },
  ...ACTION_ROWS,
  ...CHANGED_VARIANT_ROWS,
];

/**
 * The removal branch in the Changes filter: the removed Farewell under
 * Example's Screens, and the removed Compact under the Action, which carries
 * the aggregate mark. A removed row names its state and takes no changed
 * mark.
 */
const REMOVAL_BRANCH_ROWS: readonly NavNode[] = [
  EXAMPLE_ROW,
  { key: "screens", depth: 1, kind: "folder", label: "Screens", open: true },
  {
    key: EXPLORER_KEYS.farewell,
    depth: 2,
    kind: "screen",
    label: "Farewell · Removed",
  },
  ...ACTION_ROWS,
  variantRow("compact", "Compact · Removed", false),
];

/**
 * The Action branch's changes in the Changes filter's order, from which the
 * change stepper counts: the Action, then Default, Disabled, and Secondary.
 * Only Default has an artboard, so a step to another one is a picture.
 */
const ACTION_CHANGES: readonly CanvasChange[] = [
  { key: EXPLORER_KEYS.action },
  { key: EXPLORER_KEYS.default, to: E.explorerUsage },
  { key: EXPLORER_KEYS.disabled },
  { key: EXPLORER_KEYS.secondary },
];

/**
 * The direct-change branch's changes: Welcome, which Specs lists first, then
 * the Action and its three saved variants, which no artboard of this branch
 * shows.
 */
const DIRECT_CHANGE_LIST: readonly CanvasChange[] = [
  { key: "welcome", to: E.explorerAffectedDirect },
  ...ACTION_CHANGES.map(({ key }) => ({ key })),
];

/**
 * The removal branch's changes: Farewell, which Specs lists first, then the
 * removed Compact. The Action itself is unmodified, so it is no change.
 */
const REMOVAL_CHANGES: readonly CanvasChange[] = [
  { key: EXPLORER_KEYS.farewell, to: E.explorerConsumer },
  { key: EXPLORER_KEYS.compact, to: E.explorerRemovedBrowse },
];

/** The catalogue of the Action branch in the Changes filter. */
export function actionBranchChanges(activeKey: string): CatalogueView {
  return {
    filter: "changes",
    activeKey,
    rows: ACTION_BRANCH_ROWS,
    changedCount: ACTION_CHANGES.length,
    changes: ACTION_CHANGES,
  };
}

/** The catalogue of the Action branch in All, with every other row a picture. */
export function actionBranchAll(activeKey: string): CatalogueView {
  return {
    filter: "all",
    activeKey,
    rows: CANVAS_ALL_ROWS.map((row) => retarget(row, undefined)),
    changedCount: ACTION_CHANGES.length,
    changes: ACTION_CHANGES,
  };
}

/**
 * The catalogue of the direct-change branch in the Changes filter, with
 * Welcome selected. No other artboard depicts this branch, so every other row
 * is a picture.
 */
export const DIRECT_CHANGES: CatalogueView = {
  filter: "changes",
  activeKey: "welcome",
  rows: DIRECT_BRANCH_ROWS,
  changedCount: DIRECT_CHANGE_LIST.length,
  changes: DIRECT_CHANGE_LIST,
};

/**
 * The artboards of the removal branch's two changes: Farewell's previous
 * version, and the Action's variant set with its removed Compact. The
 * catalogue lists no variants, so the Action's row stands for Compact.
 */
const REMOVAL_TARGETS: Readonly<Record<string, CanvasDestination>> = {
  [EXPLORER_KEYS.farewell]: E.explorerConsumer,
  [EXPLORER_KEYS.action]: E.explorerRemovedBrowse,
};

/**
 * The catalogue of the removal branch in the Changes filter, with one of its
 * two changes selected. A row keeps the right panel's tab where its entry has
 * an artboard on it.
 */
export function removalChanges(activeKey: string): CatalogueView {
  return {
    filter: "changes",
    activeKey,
    rows: REMOVAL_BRANCH_ROWS,
    targets: REMOVAL_TARGETS,
    changedCount: REMOVAL_CHANGES.length,
    changes: REMOVAL_CHANGES,
  };
}

/**
 * The zooms that fit the removal branch's variant set, whose fifth row is
 * the removed Compact, so it fits below 100% on a desktop. Its widest frame
 * is Default's, as in the Action's set.
 */
export const REMOVED_FIT: SetFit = { ...SET_FITS.action, zoom: 94 };
