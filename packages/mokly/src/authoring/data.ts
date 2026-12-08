import { hash } from "node:crypto";

import type { ComponentWireValue } from "../generated/sidecar/ComponentWireValue.js";

export const maxDataNodes = 10_000;
export const maxDataDepth = 64;

export function reservedDataKey(key: string): boolean {
  return ["__proto__", "constructor", "prototype"].includes(key);
}

export class DataError extends Error {
  constructor(
    readonly path: string,
    reason: string,
  ) {
    super(`${path || "/"}: ${reason}`);
  }
}

/** Validate and copy data without invoking accessors or retaining caller state. */
export function copyData(value: unknown, allowReservedKeys = false): unknown {
  let nodes = 0;
  const seen = new Set<object>();
  const path: string[] = [];
  function error(reason: string): never {
    throw new DataError(
      path
        .map((key) => `/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`)
        .join(""),
      reason,
    );
  }
  function visit(input: unknown, depth: number): unknown {
    if (++nodes > maxDataNodes || depth > maxDataDepth)
      error("data exceeds its bounds");
    if (
      input === null ||
      typeof input === "string" ||
      typeof input === "boolean"
    )
      return input;
    if (typeof input === "number" && Number.isFinite(input)) return input;
    if (typeof input !== "object" || seen.has(input))
      error("value is not plain data");
    const array = Array.isArray(input);
    const proto = Object.getPrototypeOf(input);
    if (
      (!array && proto !== Object.prototype && proto !== null) ||
      Object.getOwnPropertySymbols(input).length
    )
      error("value is not plain data");
    seen.add(input);
    const keys = Object.getOwnPropertyNames(input);
    // Size an array copy from the keys that the input holds, never from its
    // authored length: an array without one key for each slot fails below.
    const output: object = !array
      ? {}
      : keys.length - 1 === input.length
        ? new Array(input.length)
        : [];
    let arrayIndices = 0;
    let arrayHasExtra = false;
    for (const key of keys) {
      if (array && key === "length") continue;
      path.push(key);
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      if (
        !descriptor ||
        !descriptor.enumerable ||
        !("value" in descriptor) ||
        (!allowReservedKeys && reservedDataKey(key))
      )
        error("invalid data property");
      Object.defineProperty(output, key, {
        value: visit(descriptor.value, depth + 1),
        enumerable: true,
        configurable: true,
        writable: true,
      });
      path.pop();
      if (array) {
        const index = Number(key);
        if (
          Number.isInteger(index) &&
          index >= 0 &&
          index < input.length &&
          String(index) === key
        )
          arrayIndices++;
        else arrayHasExtra = true;
      }
    }
    seen.delete(input);
    if (!array) return output;
    if (arrayHasExtra || arrayIndices !== input.length)
      error("array must be dense and have no extra properties");
    return output;
  }
  return visit(value, 0);
}

/** Clone only values returned by {@link copyData}, without validating them. */
export function clonePlainData(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  const output: object = Array.isArray(value) ? new Array(value.length) : {};
  for (const key of Object.keys(value))
    Object.defineProperty(output, key, {
      value: clonePlainData((value as Record<string, unknown>)[key]),
      enumerable: true,
      configurable: true,
      writable: true,
    });
  return output;
}

/** Canonical tagged values preserve negative zero and UTF-16 key ordering. */
export function encodeData(value: unknown): ComponentWireValue {
  if (value === null) return ["null"];
  if (typeof value === "number")
    return ["number", Object.is(value, -0) ? "-0" : String(value)];
  if (typeof value === "string") return ["string", value];
  if (typeof value === "boolean") return ["boolean", value];
  if (Array.isArray(value)) return ["array", value.map(encodeData)];
  return ["object", encodeEntries(value as Record<string, unknown>)];
}

/** The tagged value of each key of plain data, in UTF-16 key order. */
function encodeEntries(
  data: Record<string, unknown>,
): [string, ComponentWireValue][] {
  return Object.keys(data)
    .sort()
    .map((key) => [key, encodeData(data[key])]);
}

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
