/// <reference lib="es2024.string" />

import type { IgnoredParameter } from "../generated/sidecar/IgnoredParameter.js";

type Globals = Record<string, unknown>;

const fields = ["contentSlots", "viewports", "colorSchemes"] as const;
const views = {
  viewports: { names: ["mobile", "desktop"], unknown: "unknown-viewport" },
  colorSchemes: { names: ["light", "dark"], unknown: "unknown-color-scheme" },
} as const;

export function readStoryParameters(value: unknown) {
  const ignoredParameters: IgnoredParameter[] = [];
  const result = {
    viewports: new Map<string, Globals>(),
    colorSchemes: new Map<string, Globals>(),
    contentSlots: true,
    ignoredParameters,
  };
  if (value === undefined) return result;
  if (!isPlainObject(value)) {
    ignoredParameters.push({ path: "mokly", reason: "not-an-object" });
    return result;
  }

  const ignore = (path: string, reason: IgnoredParameter["reason"]) =>
    ignoredParameters.push({ path, reason });
  for (const [field, mapping] of supportedEntries(value, fields, (name) =>
    ignore(`mokly.${name}`, "unknown-field"),
  )) {
    const path = `mokly.${field}`;
    if (field === "contentSlots") {
      if (typeof mapping === "boolean") result.contentSlots = mapping;
      else ignore(path, "not-a-boolean");
      continue;
    }
    if (!isPlainObject(mapping)) {
      ignore(path, "not-an-object");
      continue;
    }
    const { names, unknown } = views[field];
    for (const [name, globals] of supportedEntries(mapping, names, (name) =>
      ignore(`${path}.${name}`, unknown),
    ))
      if (isPlainObject(globals)) result[field].set(name, globals);
      else ignore(`${path}.${name}`, "not-an-object");
  }
  return result;
}

/** Reads each value only after its name is known, so an authored getter of an ignored name never runs. */
function* supportedEntries<Name extends string>(
  value: Record<string, unknown>,
  names: readonly Name[],
  ignore: (name: string) => void,
): Generator<[Name, unknown]> {
  for (const key of Object.keys(value)) {
    const name = names.find((candidate) => candidate === key);
    if (name === undefined) ignore(key.toWellFormed());
    else yield [name, value[name]];
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
