/** Build detail files for tests that arrange data as decoded entries. */

import type {
  CatalogueReadModel,
  CatalogueUsage,
  DetailFileEntry,
  DetailFileUsage,
  DetailRecords,
  EntryDetail,
  EntryDetailV5,
} from "@mokly/model";

import {
  entryDetailRequest,
  type DetailRequest,
} from "../src/catalogue/detail_fences.js";
import { sameJsonValue } from "../src/catalogue/json_values.js";

export type DetailPair = readonly [DetailRequest, EntryDetailV5];

/** A current family's members, or the one member of a historical file. */
export function detailFile(
  parent: EntryDetail,
  variants: readonly EntryDetail[] = [],
): EntryDetailV5 {
  const {
    entry,
    schemaVersion,
    identity,
    detailId,
    revision,
    propSchema,
    controls,
    controlOrder,
    workspace,
  } = parent;
  const records: DetailRecords = { instances: [], slots: [], ranges: [] };
  const file = {
    schemaVersion,
    identity,
    detailId,
    kind: entry.kind,
    path: entry.path,
    ...(propSchema === undefined ? {} : { propSchema }),
    ...(controls === undefined ? {} : { controls }),
    ...(controlOrder === undefined ? {} : { controlOrder }),
    ...(workspace?.usedBy === undefined ? {} : { usedBy: workspace.usedBy }),
    ...(workspace?.affected === undefined
      ? {}
      : { affected: workspace.affected }),
    records,
    entries: [parent, ...variants].map((member) => fileEntry(member, records)),
  };
  return entry.snapshotId === undefined
    ? { ...file, revision: revision ?? 0 }
    : { ...file, snapshotId: entry.snapshotId };
}

function fileEntry(detail: EntryDetail, table: DetailRecords): DetailFileEntry {
  const {
    entry,
    details,
    before,
    reasons,
    props,
    views,
    documentKey,
    documentKeys,
    resourceEvidence,
    workspace,
  } = detail;
  return {
    path: entry.path,
    details,
    ...(before === undefined ? {} : { before }),
    ...(reasons === undefined ? {} : { reasons }),
    ...(props === undefined ? {} : { props }),
    views: views.map((view) => ({
      ...view,
      usage: fileUsage(view.usage, table),
    })),
    ...(documentKey === undefined ? {} : { documentKey }),
    ...(documentKeys === undefined ? {} : { documentKeys }),
    ...(resourceEvidence === undefined ? {} : { resourceEvidence }),
    ...(workspace === undefined
      ? {}
      : {
          workspace: {
            comparisonEligible: workspace.comparisonEligible,
            relatedComponents: workspace.relatedComponents,
            inputChanges: workspace.inputChanges,
          },
        }),
  };
}

/** Arrange a view's usage in a test file's record table. */
export function fileUsage(
  usage: CatalogueUsage,
  table: DetailRecords,
): DetailFileUsage {
  return usage.status === "ready"
    ? {
        status: "ready",
        instances: positions(usage.instances, table.instances),
        slots: positions(usage.slots, table.slots),
        ranges: positions(usage.ranges, table.ranges),
      }
    : usage;
}

function positions<T>(records: readonly T[], table: T[]): number[] {
  return records.map((record) => {
    const found = table.findIndex((candidate) =>
      sameJsonValue(candidate, record),
    );
    if (found >= 0) return found;
    return table.push(record) - 1;
  });
}

/** Test edits to the entries of an index, before writing their detail files. */
export interface DecodedDetailFixtures {
  current: Record<string, EntryDetail>;
  removed: Record<string, EntryDetail>;
}

/** Group edited entries into files using their index's family membership. */
export function fixtureDetailFiles(
  index: CatalogueReadModel,
  fixtures: DecodedDetailFixtures,
): DetailPair[] {
  const variants = new Map<string, EntryDetail[]>();
  for (const entry of [...index.screens, ...index.components]) {
    const detail = fixtures.current[entry.path];
    if (entry.variantOf === undefined || !detail) continue;
    const family = variants.get(entry.variantOf);
    if (family) family.push(detail);
    else variants.set(entry.variantOf, [detail]);
  }

  const pairs: DetailPair[] = [];
  for (const entry of [
    ...index.screens,
    ...index.components,
    ...index.pages,
    ...index.documents,
    ...index.useCases,
  ]) {
    const request = entryDetailRequest(entry, true);
    const detail = fixtures.current[entry.path];
    if (request.path === entry.path && detail)
      pairs.push([request, detailFile(detail, variants.get(entry.path))]);
  }

  for (const [snapshotId, detail] of Object.entries(fixtures.removed))
    pairs.push([{ path: detail.entry.path, snapshotId }, detailFile(detail)]);
  return pairs;
}
