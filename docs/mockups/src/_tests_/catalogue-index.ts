/**
 * The built catalogue's public read model: the catalogue index and the entry
 * details that `npm run mockups:build` writes under `mokly-static/`, read
 * through the viewer's own readers. Each reader gates its version first,
 * index 11 and detail 5, and returns a copy of the producer data.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  decodeEntryDetail,
  readCatalogueIndex,
  readEntryDetail,
} from "@mokly/viewer";
import type {
  CatalogueReadModel,
  CatalogueRecord,
  ComponentInstanceRecord,
  ComponentRangeRecord,
  ComponentSlotRecord,
  EntryDetail,
} from "@mokly/viewer";

import { cloudPart, otherPartPaths, records } from "./catalogue-part";
import { entryDetailPath, indexPath, outputRoot } from "./catalogue-paths";
import type { Scheme, Viewport } from "./catalogue-paths";

/** One rendered view of a screen or component and the usage it proves. */
export interface ViewUsage {
  viewport: Viewport;
  colorScheme: Scheme;
  instances: readonly ComponentInstanceRecord[];
  slots: readonly ComponentSlotRecord[];
  ranges: readonly ComponentRangeRecord[];
}

let built: CatalogueReadModel | undefined;
let index: CatalogueReadModel | undefined;
const details = new Map<string, EntryDetail>();

/** One output file, parsed but not yet validated. */
function readOutput(path: string): unknown {
  return JSON.parse(readFileSync(resolve(outputRoot, path), "utf8"));
}

/** Freeze a parsed value at every depth, so no test changes what another reads. */
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/** The catalogue index of the build output, with every part, read once. */
function builtIndex(): CatalogueReadModel {
  built ??= deepFreeze(readCatalogueIndex(readOutput(indexPath)));
  return built;
}

/**
 * The catalogue index of the build output, limited to the cloud part and
 * read once per process. The value is frozen; copy it with `structuredClone`
 * before a test changes it.
 */
export function catalogueIndex(): CatalogueReadModel {
  index ??= deepFreeze(cloudPart(builtIndex()));
  return index;
}

/** The paths of the built entries that belong to the other parts. */
export function otherPartEntryPaths(): string[] {
  return otherPartPaths(builtIndex());
}

/** The frozen detail of one current entry, read once per process. */
export function entryDetail(path: string): EntryDetail {
  const cached = details.get(path);
  if (cached) return cached;
  const record = catalogueEntries().find((entry) => entry.path === path);
  if (!record) throw new Error(`Missing catalogue entry: ${path}`);
  const file = readEntryDetail(readOutput(entryDetailPath(record)));
  for (const detail of decodeEntryDetail(file))
    details.set(detail.entry.path, deepFreeze(detail));
  const detail = details.get(path);
  if (!detail) throw new Error(`Missing detail entry: ${path}`);
  return detail;
}

/**
 * Every current entry record in the index's canonical order: components,
 * documents, pages, screens, then use cases, each by path, with a parent's
 * variants directly after it.
 */
export function catalogueEntries(
  model: CatalogueReadModel = catalogueIndex(),
): CatalogueRecord[] {
  return records(model);
}

/**
 * Each view of one current screen or component, with the registered
 * component instances, slots and regions that it draws, from the entry's
 * detail. A build renders every view before it writes its details, so each
 * view's usage must be ready. Pages, documents and use cases have no view.
 */
export function viewUsage(path: string): ViewUsage[] {
  return entryDetail(path).views.map(({ colorScheme, usage, viewport }) => {
    assert.ok(
      usage.status === "ready",
      `${path} ${viewport} ${colorScheme}: usage is ${usage.status}`,
    );
    const { instances, ranges, slots } = usage;
    return { viewport, colorScheme, instances, slots, ranges };
  });
}
