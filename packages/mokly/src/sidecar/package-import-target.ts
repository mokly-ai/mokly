import { PackageJson } from "./package-json.js";
import { packageTarget, selectedKey } from "./package-map.js";
import { substituteTarget } from "./path-pattern.js";

/** The one file that a `#` import selects under the active conditions, also when it is absent. */
export function packageImportTarget(
  directory: string,
  manifest: PackageJson,
  specifier: string,
  conditions: ReadonlySet<string>,
): string | undefined {
  const target = packageImport(manifest, specifier, conditions);
  return target?.startsWith("./")
    ? packageTarget(directory, target)
    : undefined;
}

/** The relative path or the package name that a `#` import selects. */
export function packageImport(
  manifest: PackageJson,
  specifier: string,
  conditions: ReadonlySet<string>,
): string | undefined {
  const imports = manifest.values("imports").at(-1);
  if (!(imports instanceof PackageJson)) return;
  const key = selectedKey(imports.entries, specifier);
  if (key === undefined) return;
  const target = activeTarget(imports.values(key).at(-1), conditions);
  return target ? substituteTarget(key, target, specifier, "all") : undefined;
}

function activeTarget(
  value: unknown,
  conditions: ReadonlySet<string>,
): string | null | undefined {
  if (typeof value === "string" || value === null) return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      // Node skips a target that no `#` import can have.
      if (
        typeof item === "string" &&
        (/^(?:\.\.)?\//.test(item) || URL.canParse(item))
      )
        continue;
      const target = activeTarget(item, conditions);
      if (typeof target === "string") return target;
    }
    return;
  }
  if (!(value instanceof PackageJson)) return;
  for (const [condition, item] of value.entries) {
    if (condition !== "default" && !conditions.has(condition)) continue;
    const target = activeTarget(item, conditions);
    if (target !== undefined) return target;
  }
}
