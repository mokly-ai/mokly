import { createHash } from "node:crypto";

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
  function visit(input: unknown, depth: number, at: string): unknown {
    if (++nodes > maxDataNodes || depth > maxDataDepth)
      throw new DataError(at, "data exceeds its bounds");
    if (
      input === null ||
      typeof input === "string" ||
      typeof input === "boolean"
    )
      return input;
    if (typeof input === "number" && Number.isFinite(input)) return input;
    if (typeof input !== "object" || input === null || seen.has(input))
      throw new DataError(at, "value is not plain data");
    const array = Array.isArray(input);
    const proto = Object.getPrototypeOf(input);
    if (
      (!array && proto !== Object.prototype && proto !== null) ||
      Object.getOwnPropertySymbols(input).length
    )
      throw new DataError(at, "value is not plain data");
    seen.add(input);
    const descriptors = Object.getOwnPropertyDescriptors(input);
    const output: Record<string, unknown> = {};
    for (const key of Object.getOwnPropertyNames(input)) {
      if (array && key === "length") continue;
      const descriptor = descriptors[key]!;
      if (
        !descriptor.enumerable ||
        !("value" in descriptor) ||
        (!allowReservedKeys && reservedDataKey(key))
      )
        throw new DataError(
          `${at}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`,
          "invalid data property",
        );
      Object.defineProperty(output, key, {
        value: visit(
          descriptor.value,
          depth + 1,
          `${at}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`,
        ),
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
    seen.delete(input);
    if (!array) return output;
    if (
      Object.keys(output).length !== input.length ||
      Array.from({ length: input.length }, (_, i) => String(i)).some(
        (key) => !Object.hasOwn(output, key),
      )
    )
      throw new DataError(
        at,
        "array must be dense and have no extra properties",
      );
    return Array.from({ length: input.length }, (_, i) => output[String(i)]);
  }
  return visit(value, 0, "");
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
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

/** Hash structured data with the canonical props value encoding. */
export function reviewMaterialKey(value: unknown): string {
  return digest(encodeData(copyData(value)));
}
