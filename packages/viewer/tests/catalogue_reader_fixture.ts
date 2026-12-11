/** The protocol's catalogue index and detail fixtures as the shell reads them. */

import fs from "node:fs";

import type {
  CatalogueReadModel,
  DetailView,
  EntryDetail,
  EntryDetailV5,
  FamilyDetailFile,
  HistoricalDetailFile,
} from "@mokly/model";

import {
  detailKey,
  type DetailRequest,
} from "../src/catalogue/detail_fences.js";
import {
  decodeEntryDetail,
  readEntryDetail,
} from "../src/catalogue/detail_reader.js";
import { holdDetail, type HeldDetails } from "../src/catalogue/held_details.js";
import { readCatalogueIndex } from "../src/catalogue/index_reader.js";
import type { ShellCatalogueReadModel } from "../src/catalogue/scoped_types.js";
import { shellCatalogueModel } from "../src/catalogue/shell_model.js";
import { createCatalogue, type Catalogue } from "../src/shell/catalogue.js";
import { routeFromUrl, type ShellRoute } from "../src/shell/routes.js";

import type {
  DecodedDetailFixtures,
  DetailPair,
} from "./detail_file_fixture.js";

/** Current families by parent path, and historical files by snapshot id. */
export interface DetailFixtures {
  current: Record<string, FamilyDetailFile>;
  removed: Record<string, HistoricalDetailFile>;
}

function fixtureJson(name: string): unknown {
  return JSON.parse(
    fs.readFileSync(
      new URL(`../../../docs/protocol/fixtures/${name}`, import.meta.url),
      "utf8",
    ),
  );
}

/** A fresh, mutable copy of the index fixture before validation. */
export function rawIndexFixture(): CatalogueReadModel {
  return fixtureJson("catalogue.json") as CatalogueReadModel;
}

/** The validated index fixture, after an optional edit of the raw copy. */
export function indexFixture(
  edit?: (index: CatalogueReadModel) => void,
): CatalogueReadModel {
  const raw = rawIndexFixture();
  edit?.(raw);
  return readCatalogueIndex(raw);
}

/** A fresh, mutable copy of every detail file fixture. */
export function rawDetailFixtures(): DetailFixtures {
  return fixtureJson("entry-details.json") as DetailFixtures;
}

/** A file of the shared record fixture set, as the shell reads it. */
export function detailRecordsFixture(
  name: "family" | "cycle" | "outside-table",
): EntryDetailV5 {
  return readEntryDetail(fixtureJson(`detail-records/${name}.json`));
}

/** The decoded usage of each view that `detail-records/family.json` gives. */
interface DecodedRecordsFixture {
  entries: {
    path: string;
    views: Pick<DetailView, "viewport" | "colorScheme" | "usage">[];
  }[];
}

/** The expected decoded records of the shared record fixture set. */
export function decodedRecordsFixture(): DecodedRecordsFixture {
  return fixtureJson("detail-records/decoded.json") as DecodedRecordsFixture;
}

/** The requested wire file, keyed by parent path or removed snapshot. */
export function detailFileFixture(request: {
  path: string;
  snapshotId?: never;
}): FamilyDetailFile;
export function detailFileFixture(request: {
  path: string;
  snapshotId: string;
}): HistoricalDetailFile;
export function detailFileFixture(request: DetailRequest): EntryDetailV5;
export function detailFileFixture(request: DetailRequest): EntryDetailV5 {
  const fixtures = rawDetailFixtures();
  const file =
    request.snapshotId === undefined
      ? fixtures.current[request.path]
      : fixtures.removed[request.snapshotId];
  if (!file || file.path !== request.path)
    throw new Error(`Missing detail file fixture ${detailKey(request)}`);
  return readEntryDetail(file);
}

/** A decoded fixture member, including variants held by their family. */
export function detailFixture(request: DetailRequest): EntryDetail {
  const fixtures = rawDetailFixtures();
  const file =
    request.snapshotId === undefined
      ? Object.values(fixtures.current).find((family) =>
          family.entries.some(({ path }) => path === request.path),
        )
      : fixtures.removed[request.snapshotId];
  const entry =
    file &&
    decodeEntryDetail(file).find((entry) => entry.entry.path === request.path);
  if (!entry)
    throw new Error(`Missing detail entry fixture ${detailKey(request)}`);
  return entry;
}

/** Independent decoded entries for tests that edit individual members. */
export function decodedDetailFixtures(): DecodedDetailFixtures {
  const { current, removed } = rawDetailFixtures();
  return {
    current: Object.fromEntries(
      Object.values(current).flatMap((file) =>
        decodeEntryDetail(file).map((entry) => [
          entry.entry.path,
          structuredClone(entry),
        ]),
      ),
    ),
    removed: Object.fromEntries(
      Object.entries(removed).map(([snapshotId, file]) => [
        snapshotId,
        decodeEntryDetail(file)[0]!,
      ]),
    ),
  };
}

/** Each wire file and its request, optionally limited to the given families. */
export function detailPairs(
  paths?: readonly string[],
  fixtures = rawDetailFixtures(),
): DetailPair[] {
  const pairs: DetailPair[] = [];
  for (const [path, file] of Object.entries(fixtures.current))
    if (!paths || paths.includes(path))
      pairs.push([{ path }, readEntryDetail(file)]);
  for (const [snapshotId, file] of Object.entries(fixtures.removed))
    if (!paths || paths.includes(file.path))
      pairs.push([{ path: file.path, snapshotId }, readEntryDetail(file)]);
  return pairs;
}

/** Decode the files for a shell model without running a transport. */
export function heldFiles(pairs: readonly DetailPair[]): HeldDetails {
  return new Map(
    pairs.map(([request, detail]) => [
      detailKey(request),
      holdDetail(request, detail),
    ]),
  );
}

/** The shared fixture decoded as the shell would hold it. */
export function heldDetails(paths?: readonly string[]): HeldDetails {
  return heldFiles(detailPairs(paths));
}

/** The working shell model of an index and its held detail files. */
export function shellModelFixture(
  index: CatalogueReadModel = indexFixture(),
  details: HeldDetails = heldDetails(),
): ShellCatalogueReadModel {
  return shellCatalogueModel(index, details);
}

/** The shell's display catalogue of an index and its held detail files. */
export function catalogueFixture(
  index: CatalogueReadModel = indexFixture(),
  details: HeldDetails = heldDetails(),
): Catalogue {
  return createCatalogue(shellModelFixture(index, details));
}

/** A route resolved against the fixture's index before any detail is held. */
export function fixtureRoute(path: string): ShellRoute {
  return routeFromUrl(
    catalogueFixture(indexFixture(), new Map()),
    new URL(path, "https://catalogue.test"),
  );
}

/**
 * Each light view followed by its dark twin, which is the index and detail
 * axis order. A dark detail view gets its own document key, and an index view
 * has none.
 */
export function withDarkViews<
  View extends { colorScheme: "light" | "dark"; documentKey?: string },
>(views: readonly View[]): View[] {
  return views.flatMap((view) => [
    view,
    {
      ...structuredClone(view),
      colorScheme: "dark" as const,
      ...(view.documentKey === undefined
        ? {}
        : { documentKey: [...view.documentKey].reverse().join("") }),
    },
  ]);
}
