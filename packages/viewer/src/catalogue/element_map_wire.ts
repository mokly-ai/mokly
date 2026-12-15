import type {
  ElementMapV1,
  ElementPlace,
  ElementRegion,
  ElementRegionKind,
  ElementRow,
  ElementSource,
} from "@mokly/model";

import { isWellFormedString } from "./element_map_json.js";

/** The Rust decoder reads an unsigned byte before checking the namespace. */
type WireRow<Row extends ElementRow = ElementRow> = {
  [Index in keyof Row]: Index extends "1" ? number : Row[Index];
};

export type ElementMapWire = Omit<ElementMapV1, "rows"> & {
  rows: readonly WireRow[];
};

export function hasElementMapWireShape(
  value: Record<string, unknown>,
): value is ElementMapWire {
  return (
    value.schemaVersion === 1 &&
    isInteger(value.count) &&
    isDigest(value.tagChecksum) &&
    isArray(value.strings) &&
    value.strings.every(isWellFormedString) &&
    isArray(value.regions) &&
    value.regions.every(isRegion) &&
    isArray(value.rows) &&
    value.rows.every(isWireRow)
  );
}

function isArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function isInteger(value: unknown): value is number {
  return typeof value === "number" && value >= 0 && Number.isSafeInteger(value);
}

function isOptionalIndex(value: unknown): value is number | null {
  return value === null || isInteger(value);
}

function isDigest(value: unknown): value is number {
  return isInteger(value) && value <= 0xffff_ffff;
}

function isRegionKind(value: unknown): value is ElementRegionKind {
  return value === "root" || value === "instance" || value === "slot";
}

function isRegion(value: unknown): value is ElementRegion {
  return (
    isArray(value) &&
    value.length === 3 &&
    isRegionKind(value[0]) &&
    (value[1] === null || isWellFormedString(value[1])) &&
    (value[2] === null || isPlace(value[2]))
  );
}

function isPlace(value: unknown): value is ElementPlace {
  return (
    isArray(value) &&
    value.length === 2 &&
    isOptionalIndex(value[0]) &&
    isInteger(value[1])
  );
}

function isWireRow(value: unknown): value is WireRow {
  return (
    isArray(value) &&
    value.length === 8 &&
    isInteger(value[0]) &&
    isInteger(value[1]) &&
    value[1] <= 0xff &&
    isOptionalIndex(value[2]) &&
    isOptionalIndex(value[3]) &&
    isOptionalIndex(value[4]) &&
    isOptionalIndex(value[5]) &&
    (value[6] === null || isSource(value[6])) &&
    isDigest(value[7])
  );
}

function isSource(value: unknown): value is ElementSource {
  return (
    isArray(value) &&
    value.length === 3 &&
    isInteger(value[0]) &&
    isInteger(value[1]) &&
    isInteger(value[2])
  );
}
