import type { ElementMapV1 } from "@mokly/model";

import { record } from "../components/data.js";

import { scanElementMapKeys } from "./element_map_json.js";
import {
  checkElementMapContent,
  ElementMapContentError,
  type ElementMapContentRule,
} from "./element_map_validation.js";
import { hasElementMapWireShape } from "./element_map_wire.js";

export const MAX_ELEMENT_MAP_BYTES = 64 * 1024 * 1024;

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export type ElementMapRule = "size" | "version" | ElementMapContentRule;

export type ElementMapReadResult =
  | { kind: "map"; map: ElementMapV1 }
  | { kind: "invalid"; rule: ElementMapRule };

/** Read and check the original map bytes before making the parsed map available. */
export function readElementMap(bytes: Uint8Array): ElementMapReadResult {
  if (bytes.byteLength > MAX_ELEMENT_MAP_BYTES)
    return { kind: "invalid", rule: "size" };

  let text: string;
  let value: unknown;
  try {
    text = decoder.decode(bytes);
    value = JSON.parse(text);
  } catch {
    return { kind: "invalid", rule: "shape" };
  }
  if (!record(value)) return { kind: "invalid", rule: "shape" };
  const keys = scanElementMapKeys(text);
  if (!keys) return { kind: "invalid", rule: "shape" };
  if (!keys.hasVersion || value.schemaVersion !== 1)
    return { kind: "invalid", rule: "version" };
  if (!keys.complete || !hasElementMapWireShape(value))
    return { kind: "invalid", rule: "shape" };

  try {
    checkElementMapContent(value);
  } catch (error) {
    if (error instanceof ElementMapContentError)
      return { kind: "invalid", rule: error.rule };
    throw error;
  }
  return {
    kind: "map",
    map: keepMapFields(value),
  };
}

/**
 * Drop additive wire fields before the map enters the cache. The copy names
 * each field of the format, so the compiler checks it against the map type.
 */
function keepMapFields({
  schemaVersion,
  count,
  tagChecksum,
  strings,
  regions,
  rows,
}: ElementMapV1): ElementMapV1 {
  return { schemaVersion, count, tagChecksum, strings, regions, rows };
}
