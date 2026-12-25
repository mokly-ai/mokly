/// <reference lib="es2024.string" />

import type { IgnoredParameter } from "../generated/sidecar/IgnoredParameter.js";

type Globals = Record<string, unknown>;

const viewNames = {
  viewports: ["mobile", "desktop"],
  colorSchemes: ["light", "dark"],
};
const fields = ["contentSlots", ...Object.keys(viewNames)];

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

  for (const [field, mapping] of supportedEntries(value, fields)) {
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

/**
 * The parameters of one level for Storybook's merge, which reads each value of
 * the `mokly` parameter when two levels set it.
 */
export function mergeableParameters<T extends { mokly?: unknown }>(
  parameters: T,
): T {
  if (!Object.hasOwn(parameters, "mokly")) return parameters;
  const copy = { ...parameters };
  copy.mokly = mergeableMap(copy.mokly, fields, (field, value) =>
    field === "viewports" || field === "colorSchemes"
      ? mergeableMap(value, viewNames[field])
      : value,
  );
  return copy;
}

/** A copy of a map that runs no authored getter under or in an unsupported name. */
function mergeableMap(
  value: unknown,
  names: readonly string[],
  read = (_name: string, supported: unknown) => supported,
): unknown {
  if (!isPlainObject(value)) return value;
  const copy: Globals = {};
  for (const name of Object.keys(value))
    Object.defineProperty(copy, name, {
      configurable: true,
      enumerable: true,
      get: () =>
        names.includes(name)
          ? read(name, value[name])
          : mergeableMap(
              Object.getOwnPropertyDescriptor(value, name)?.value,
              [],
            ),
    });
  return copy;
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

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
