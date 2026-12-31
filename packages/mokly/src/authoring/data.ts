import { hash } from "node:crypto";

import type { ComponentWireValue } from "../generated/sidecar/ComponentWireValue.js";

import { copyData, encodeData, encodeEntries } from "./plain-data.js";

export {
  clonePlainData,
  copyData,
  DataError,
  encodeData,
  maxDataDepth,
  maxDataNodes,
  reservedDataKey,
} from "./plain-data.js";

/**
 * The wire props and the material key of validated plain props, from one
 * encoding. The key equals `reviewMaterialKey` of the props.
 */
export function encodeProps(props: Record<string, unknown>): {
  props: Record<string, ComponentWireValue>;
  key: string;
} {
  const entries = encodeEntries(props);
  return {
    props: Object.fromEntries(entries),
    key: digest(["object", entries]),
  };
}

export function digest(value: unknown): string {
  return hash("sha256", JSON.stringify(value), "hex");
}

/** Hash structured data with the canonical props value encoding. */
export function reviewMaterialKey(value: unknown): string {
  return digest(encodeData(copyData(value)));
}
