/** Published catalogues of plain entries, built through the index reader. */

import { createHash } from "node:crypto";

import type {
  CatalogueComponent,
  CatalogueComponentParent,
  CatalogueDocument,
  CatalogueNode,
  CataloguePage,
  CatalogueRecord,
  CatalogueScreen,
  CatalogueScreenParent,
  CatalogueScreenVariant,
  CatalogueUseCase,
  EntryDetail,
  DetailMetadata,
  RemovedCatalogueRecord,
  RemovedEntry,
} from "@mokly/model";

import { readCatalogueIndex } from "../src/catalogue/index_reader.js";
import type { ShellCatalogueReadModel } from "../src/catalogue/scoped_types.js";
import { shellCatalogueModel } from "../src/catalogue/shell_model.js";
import type { Catalogue } from "../src/shell/catalogue.js";
import { createCatalogue } from "../src/shell/catalogue.js";

import { heldFiles, rawIndexFixture } from "./catalogue_reader_fixture.js";
import {
  fixtureDetailFiles,
  type DecodedDetailFixtures,
} from "./detail_file_fixture.js";

/** The Changes state of one published entry. */
export type ScreenChange = "changed" | "removed" | "unmodified";

/** A stable 64-digit hash for a test identity. */
function hash(seed: string): string {
  return createHash("sha256").update(seed).digest("hex");
}

/** Ready Changes, which include a changed or removed entry. */
function readyChanges(change: ScreenChange) {
  return {
    included: change !== "unmodified",
    kind: change,
    status: "ready" as const,
  };
}

/** A light mobile and desktop view; only a changed one offers a comparison. */
function lightViews(change: ScreenChange) {
  return (["mobile", "desktop"] as const).map((viewport) => ({
    colorScheme: "light" as const,
    comparison: {
      eligible: change === "changed",
      kind: change,
      status: "ready" as const,
    },
    viewport,
  }));
}

/** One screen parent with light mobile and desktop views. */
export function publishedScreen(
  path: string,
  title: string,
  change: ScreenChange = "unmodified",
): CatalogueScreenParent {
  return {
    changes: readyChanges(change),
    colorSchemes: ["light"],
    details: { sourcePath: `specs/${path}.mockup.tsx` },
    detailId: hash(`detail:${path}`),
    kind: "screen",
    path,
    tags: [],
    title,
    useCasePaths: [],
    views: lightViews(change),
  };
}

export function publishedScreenVariant(
  path: string,
  title: string,
  change: ScreenChange,
  variantOf: string,
): CatalogueScreenVariant {
  const { detailId: _detailId, ...screen } = publishedScreen(
    path,
    title,
    change,
  );
  return { ...screen, variantOf };
}

/** One Markdown document record with a light render. */
export function publishedDocument(
  path: string,
  title: string,
  change: ScreenChange = "unmodified",
): CatalogueDocument {
  return {
    changes: readyChanges(change),
    colorSchemes: ["light"],
    details: { sourcePath: `specs/${path}.md` },
    detailId: hash(`detail:${path}`),
    kind: "document",
    path,
    tags: [],
    title,
  };
}

/** One whole-document page record. */
export function publishedPage(
  path: string,
  title: string,
  change: ScreenChange = "unmodified",
): CataloguePage {
  return {
    changes: readyChanges(change),
    details: { sourcePath: `specs/${path}.mockup.tsx` },
    detailId: hash(`detail:${path}`),
    kind: "page",
    path,
    tags: [],
    title,
  };
}

/**
 * One use case whose steps show these screens in order. Each step screen
 * must list the use case in its `useCasePaths`.
 */
export function publishedUseCase(
  path: string,
  title: string,
  steps: readonly string[],
): CatalogueUseCase {
  return {
    changes: readyChanges("unmodified"),
    details: { sourcePath: `specs/${path}.mockup.tsx` },
    detailId: hash(`detail:${path}`),
    kind: "use-case",
    path,
    steps: steps.map((screenPath) => ({ screenPath })),
    tags: [],
    title,
  };
}

/** One component parent without props, slots, or variants. */
export function publishedComponent(
  path: string,
  title: string,
  change: ScreenChange = "unmodified",
): CatalogueComponentParent {
  return {
    changes: readyChanges(change),
    colorSchemes: ["light"],
    comparison: {
      eligible: change === "changed" || change === "removed",
      kind: change,
      status: "ready",
    },
    details: { sourcePath: `specs/${path}.mockup.tsx` },
    detailId: hash(`detail:${path}`),
    kind: "component",
    path,
    slots: [],
    suppliedSlots: [],
    tags: [],
    title,
    views: lightViews(change),
  };
}

/** A current entry that moved from `previousPath`; Changes lists each move. */
export function movedEntry<T extends CatalogueRecord>(
  record: T,
  previousPath: string,
): T {
  const changed =
    record.changes.status === "ready" && record.changes.kind === "changed";
  return {
    ...record,
    changes: {
      included: true,
      kind: changed ? "changed" : "unmodified",
      status: "ready",
    },
    previousPath,
  };
}

/** A removed record with its base folder titles and optional parent title. */
export function removedEntry(
  record: RemovedCatalogueRecord,
  folderTitles: readonly string[],
  parentTitle?: string,
): RemovedEntry {
  return {
    entry: record,
    folderTitles: [...folderTitles],
    ...(parentTitle === undefined ? {} : { parentTitle }),
    ...(record.kind === "screen" ||
    record.kind === "page" ||
    record.kind === "document"
      ? { preview: { kind: record.kind } }
      : {}),
    snapshotId: hash(`removed:${record.path}`),
  };
}

/** A removed screen variant with its base folder titles and parent title. */
export function removedScreenVariant(
  path: string,
  title: string,
  parent: { path: string; title: string },
  folderTitles: readonly string[],
): RemovedEntry {
  return removedEntry(
    { ...publishedScreen(path, title, "removed"), variantOf: parent.path },
    folderTitles,
    parent.title,
  );
}

/** The entries, removed entries, and tree of one published index. */
export interface PublishedEntries {
  components?: readonly CatalogueComponent[];
  relatedDocs?: Readonly<Record<string, string[]>>;
  documents?: readonly CatalogueDocument[];
  pages?: readonly CataloguePage[];
  removedEntries?: readonly RemovedEntry[];
  screens?: readonly CatalogueScreen[];
  tree: readonly CatalogueNode[];
  useCases?: readonly CatalogueUseCase[];
}

/**
 * The validated shell model of one index that holds only these entries,
 * removed entries, and tree, with Changes ready.
 */
export function publishedModel(
  input: PublishedEntries,
): ShellCatalogueReadModel {
  const raw = rawIndexFixture();
  raw.components = [...(input.components ?? [])];
  raw.documents = [...(input.documents ?? [])];
  raw.pages = [...(input.pages ?? [])];
  raw.screens = [...(input.screens ?? [])];
  raw.useCases = [...(input.useCases ?? [])];
  raw.removedEntries = [...(input.removedEntries ?? [])];
  raw.tree = [...input.tree];
  const details: DecodedDetailFixtures = { current: {}, removed: {} };
  const add = (
    entry: CatalogueRecord | RemovedCatalogueRecord,
    snapshotId?: string,
  ) => {
    const relatedDocs = input.relatedDocs?.[entry.path];
    if (relatedDocs === undefined) return;
    const metadata: DetailMetadata = { description: entry.title, relatedDocs };
    const detail: EntryDetail = {
      schemaVersion: 5,
      detailId: "detailId" in entry ? entry.detailId : "a".repeat(64),
      identity: raw.identity,
      ...(snapshotId ? {} : { revision: raw.revision }),
      entry: {
        path: entry.path,
        kind: entry.kind,
        ...(snapshotId ? { snapshotId } : {}),
      },
      details: metadata,
      views: [],
    };
    if (snapshotId === undefined) details.current[entry.path] = detail;
    else details.removed[snapshotId] = detail;
  };
  for (const entry of [
    ...raw.components,
    ...raw.documents,
    ...raw.pages,
    ...raw.screens,
    ...raw.useCases,
  ])
    add(entry);
  for (const entry of raw.removedEntries) add(entry.entry, entry.snapshotId);
  return shellCatalogueModel(
    readCatalogueIndex(raw),
    heldFiles(fixtureDetailFiles(raw, details)),
  );
}

/** The shell catalogue that a delivery builds from those published entries. */
export function publishedCatalogue(input: PublishedEntries): Catalogue {
  return createCatalogue(publishedModel(input));
}
