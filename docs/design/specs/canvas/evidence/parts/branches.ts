import { COMPONENT_NAVIGATION } from "../../../parts/component_nav_data.js";
import { ENTRY_PATHS } from "../../../parts/entry_paths.js";
import type { NavNode } from "../../../parts/nav.js";
import type { CatalogueView } from "../../parts/catalogue.js";
import type { CanvasChange } from "../../parts/change_steps.js";
import { CANVAS_ENTRIES, type CanvasEntry } from "../../parts/entries.js";
import { CANVAS_ALL_ROWS, retarget } from "../../parts/nav_rows.js";

import { EVIDENCE_PAGES as E } from "./destinations.js";

/*
 * The branches that the Comparison evidence artboards depict beside the
 * canonical one. Each changed a stylesheet, apart from the excluded content
 * branch, whose only change lies in Welcome's navigation. Each branch is a
 * story of its own, so a catalogue row opens only an artboard of its story,
 * and every other row is a picture.
 */

/** An unmodified entry: no status pill, and no Changes section in Browse. */
function unmodified(entry: CanvasEntry): CanvasEntry {
  return { ...entry, status: undefined };
}

/** The entries of these branches that differ from the canonical branch. */
export const EVIDENCE_ENTRIES = {
  /** Details on the styles branch, which links only the excluded stylesheet. */
  details: unmodified(CANVAS_ENTRIES.details),
  /** Welcome on the excluded content branch. */
  welcome: unmodified(CANVAS_ENTRIES.welcome),
  /** The Getting started page, which the handbook branch changed. */
  page: {
    title: "Getting started",
    slug: "getting-started",
    path: ENTRY_PATHS.gettingStarted,
    kind: "document",
    status: "changed",
    inspectable: false,
  },
} as const satisfies Record<string, CanvasEntry>;

/** The canonical tree in All, with every row a picture. */
const QUIET_ROWS: readonly NavNode[] = CANVAS_ALL_ROWS.map((row) =>
  retarget(row, undefined),
);

/** The styles branch in All: Welcome carries the changed mark. */
const STYLES_ALL_ROWS: readonly NavNode[] = QUIET_ROWS.map((row) =>
  row.key === "welcome" ? { ...row, changed: true } : row,
);

/** Welcome alone in the Changes filter, as each styles branch lists it. */
const STYLES_CHANGES_ROWS: readonly NavNode[] = [
  { key: "example", depth: 0, kind: "folder", label: "Example", open: true },
  { key: "screens", depth: 1, kind: "folder", label: "Screens", open: true },
  {
    key: "welcome",
    changed: true,
    depth: 2,
    kind: "screen",
    label: "Welcome",
  },
];

/**
 * The handbook branch in the Changes filter: the Getting started page under
 * Example, and the Action with its three saved variants under Example's
 * Components, each changed.
 */
const HANDBOOK_ROWS: readonly NavNode[] = [
  { key: "example", depth: 0, kind: "folder", label: "Example", open: true },
  {
    key: "getting-started",
    changed: true,
    depth: 1,
    kind: "page",
    label: "Getting started",
  },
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
    label: COMPONENT_NAVIGATION.action.title,
  },
  ...COMPONENT_NAVIGATION.action.variants.map((variant): NavNode => ({
    key: variant.id,
    changed: true,
    depth: 3,
    kind: "variant",
    label: variant.title,
  })),
];

/**
 * The entries that a Changes filter lists, by its rows, folders left out,
 * from which the change stepper counts. No artboard shows another entry of
 * these branches, so each step is a picture.
 */
function listedChanges(rows: readonly NavNode[]): readonly CanvasChange[] {
  return rows
    .filter((row) => row.kind !== "folder")
    .map(({ key }) => ({ key }));
}

/** Welcome alone, on each branch whose changed stylesheet reaches it. */
const STYLES_LISTED = listedChanges(STYLES_CHANGES_ROWS);

/** Getting started, then the Action and its three saved variants. */
const HANDBOOK_LISTED = listedChanges(HANDBOOK_ROWS);

/** A styles branch in the Changes filter, with Welcome selected. */
export const STYLES_CHANGES: CatalogueView = {
  filter: "changes",
  activeKey: "welcome",
  rows: STYLES_CHANGES_ROWS,
  changedCount: STYLES_LISTED.length,
  changes: STYLES_LISTED,
};

/**
 * The styles branch in All, with the entry of the given row selected.
 * Details opens its own state, which has no Changes section and no change
 * stepper.
 */
export function stylesAll(activeKey: "details" | "welcome"): CatalogueView {
  return {
    filter: "all",
    activeKey,
    rows: STYLES_ALL_ROWS,
    targets: { details: E.evidenceUnchanged },
    changedCount: STYLES_LISTED.length,
    changes: STYLES_LISTED,
  };
}

/** A branch without Changes rows in All, with the given row selected. */
export function quietAll(activeKey: string): CatalogueView {
  return {
    filter: "all",
    activeKey,
    rows: QUIET_ROWS,
    changedCount: 0,
  };
}

/** The handbook branch in the Changes filter, with Getting started selected. */
export const HANDBOOK_CHANGES: CatalogueView = {
  filter: "changes",
  activeKey: "getting-started",
  rows: HANDBOOK_ROWS,
  changedCount: HANDBOOK_LISTED.length,
  changes: HANDBOOK_LISTED,
};
