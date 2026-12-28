import type { NavNode } from "../../../parts/nav.js";
import { REMOVED_VARIANT_ROWS } from "../../../parts/variant_nav_data.js";
import type { CatalogueView } from "../../parts/catalogue.js";
import type { CanvasChange } from "../../parts/change_steps.js";

import { OUTCOME_PAGES as O } from "./destinations.js";
import {
  LIGHT_ONLY_RECORD,
  REMOVED_PAGE_RECORDS,
  REMOVED_VARIANT_RECORD,
  type RemovedRecord,
} from "./removed_entries.js";

/*
 * The removed entries stand on four branches. The canonical branch removed
 * five screens, which its Changes filter lists last, after the moved
 * entries: Farewell, Survey, Invite, Archive and Timeline. The handbook
 * branch removed the Handbook folder with its four pages, which its Changes
 * filter lists flat, because their folder is gone. Two branches of their own
 * removed one entry each: Welcome's saved variant Save failed, which stays
 * under its surviving parent, and the Payment terms document, after the
 * catalogue enabled Dark. On a branch of its own, a row opens an artboard of
 * that branch, and every other row is a picture.
 */

/** The canonical branch in the Changes filter with a removed screen selected. */
export function canonicalRemoved(record: RemovedRecord): CatalogueView {
  return { filter: "changes", activeKey: record.key };
}

/** The artboard of each removed page, in the handbook branch's order. */
const PAGE_ARTBOARDS = [
  [REMOVED_PAGE_RECORDS.gettingStarted, O.removedDocument],
  [REMOVED_PAGE_RECORDS.fieldGuide, O.removedDocumentLong],
  [REMOVED_PAGE_RECORDS.printingTips, O.removedDocumentLoading],
  [REMOVED_PAGE_RECORDS.styleNotes, O.removedDocumentUnavailable],
] as const;

/** The handbook branch's four flat rows, each opening its artboard. */
const HANDBOOK_ROWS: readonly NavNode[] = PAGE_ARTBOARDS.map(
  ([record, to]) => ({
    key: record.key,
    depth: 0,
    kind: "page" as const,
    label: `${record.entry.title} · Removed`,
    to,
  }),
);

/** The handbook branch's changes: its four removed pages, in their order. */
const HANDBOOK_CHANGES: readonly CanvasChange[] = PAGE_ARTBOARDS.map(
  ([record, to]) => ({ key: record.key, to }),
);

/** The handbook branch in the Changes filter with a removed page selected. */
export function handbookRemoved(record: RemovedRecord): CatalogueView {
  return {
    filter: "changes",
    activeKey: record.key,
    rows: HANDBOOK_ROWS,
    changedCount: HANDBOOK_CHANGES.length,
    changes: HANDBOOK_CHANGES,
  };
}

/** The branch that removed Payment terms: its one row, selected. */
export const LIGHT_ONLY_CHANGES: CatalogueView = {
  filter: "changes",
  activeKey: LIGHT_ONLY_RECORD.key,
  rows: [
    {
      key: LIGHT_ONLY_RECORD.key,
      depth: 0,
      kind: "document",
      label: `${LIGHT_ONLY_RECORD.entry.title} · Removed`,
    },
  ],
  changedCount: 1,
  changes: [{ key: LIGHT_ONLY_RECORD.key }],
};

/**
 * The branch that removed Save failed: the Removed row under Welcome, which
 * keeps the aggregate mark, selected. The deletion is a later state of the
 * same group, so Welcome's row is a picture.
 */
export const VARIANT_CHANGES: CatalogueView = {
  filter: "changes",
  activeKey: REMOVED_VARIANT_RECORD.key,
  rows: REMOVED_VARIANT_ROWS,
  changedCount: 1,
  changes: [{ key: REMOVED_VARIANT_RECORD.key }],
};
