/// <reference lib="es2024.string" />

import type { IgnoredParameter } from "../generated/sidecar/IgnoredParameter.js";

type Globals = Record<string, unknown>;

export const viewNames = {
  viewports: ["mobile", "desktop"],
  colorSchemes: ["light", "dark"],
};
export const parameterFields = ["contentSlots", ...Object.keys(viewNames)];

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

  for (const [field, mapping] of supportedEntries(value, parameterFields)) {
    const path = `mokly.${field.toWellFormed()}`;
    if (field === "contentSlots") {
      if (typeof mapping === "boolean") result.contentSlots = mapping;
      else ignoredParameters.push({ path, reason: "not-a-boolean" });
      continue;
    }
    if (field !== "viewports" && field !== "colorSchemes") {
      ignoredParameters.push({ path, reason: "unknown-field" });
      continue;
    }
    if (!isPlainObject(mapping)) {
      ignoredParameters.push({ path, reason: "not-an-object" });
      continue;
    }
    const names = viewNames[field];
    for (const [name, globals] of supportedEntries(mapping, names)) {
      const valuePath = `${path}.${name.toWellFormed()}`;
      if (!names.includes(name)) {
        ignoredParameters.push({
          path: valuePath,
          reason:
            field === "viewports" ? "unknown-viewport" : "unknown-color-scheme",
        });
      } else if (!isPlainObject(globals)) {
        ignoredParameters.push({ path: valuePath, reason: "not-an-object" });
      } else {
        result[field].set(name, globals);
      }
    }
  }
  return result;
}

/** The entries of a map. An authored getter of an unsupported name does not run. */
function supportedEntries(
  value: Record<string, unknown>,
  names: readonly string[],
): [name: string, value: unknown][] {
  return Object.keys(value).map((name) => [
    name,
    names.includes(name) ? value[name] : undefined,
  ]);
}

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
