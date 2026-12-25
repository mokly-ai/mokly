import type { BuildOptions, ImportKind } from "esbuild";

import { PackageJson, packageFolderKey } from "./package-json.js";
import { packageTarget, selectedKey } from "./package-map.js";
import { substituteTarget } from "./path-pattern.js";

/** The manifest fields and the export conditions that one lookup uses. */
export interface PackageSelection {
  mainFields: readonly string[];
  conditions: ReadonlySet<string>;
}

/** Node's selection for a CommonJS `require`. */
export const nodeSelection: PackageSelection = {
  mainFields: ["main"],
  conditions: new Set([
    "node",
    "require",
    "node-addons",
    ...(process.features.require_module ? ["module-sync"] : []),
  ]),
};

/** The selection of a Node-platform esbuild bundle for one kind of import. */
export function bundleSelection(
  options: Pick<BuildOptions, "conditions" | "mainFields">,
  kind: ImportKind | undefined,
): PackageSelection {
  const conditions = new Set(["node", ...(options.conditions ?? ["module"])]);
  if (kind === "require-call" || kind === "require-resolve")
    conditions.add("require");
  else if (kind !== "import-rule" && kind !== "url-token")
    conditions.add("import");
  return { mainFields: options.mainFields ?? ["main", "module"], conditions };
}

/** The one file that `exports` selects under the active conditions, also when it is absent. */
export function packageExportTarget(
  directory: string,
  exports: unknown,
  subpath: string,
  conditions: ReadonlySet<string>,
): string | undefined {
  const keys =
    exports instanceof PackageJson ? exports.entries.map(([key]) => key) : [];
  if (!keys.some((key) => key.startsWith("."))) {
    const target =
      subpath === "." ? activeTarget(exports, conditions, false) : undefined;
    return target ? packageTarget(directory, target) : undefined;
  }
  if (
    !(exports instanceof PackageJson) ||
    keys.some((key) => !key.startsWith("."))
  )
    return;
  const key = selectedKey(exports.entries, subpath);
  if (key === undefined) return;
  const folder = packageFolderKey(key);
  const target = activeTarget(exports.values(key)[0], conditions, folder);
  if (!target) return;
  const file = folder
    ? target + subpath.slice(key.length)
    : substituteTarget(key, target, subpath, "all");
  return file === undefined ? undefined : packageTarget(directory, file);
}

/** A string is the target, `null` blocks the export, and `undefined` matches no condition. */
function activeTarget(
  value: unknown,
  conditions: ReadonlySet<string>,
  folder: boolean,
): string | null | undefined {
  if (typeof value === "string")
    return insidePackage(value) && (!folder || value.endsWith("/"))
      ? value
      : null;
  if (Array.isArray(value)) {
    let blocked = value.length === 0;
    for (const item of value) {
      const target = activeTarget(item, conditions, folder);
      if (target) return target;
      blocked ||= target === null;
    }
    return blocked ? null : undefined;
  }
  if (!(value instanceof PackageJson)) return null;
  for (const [condition, item] of value.entries) {
    if (condition !== "default" && !conditions.has(condition)) continue;
    const target = activeTarget(item, conditions, folder);
    if (target !== undefined) return target;
  }
}

function insidePackage(target: string): boolean {
  return (
    target.startsWith("./") &&
    !target
      .slice(2)
      .split(/[\\/]/)
      .some((segment) => [".", "..", "node_modules"].includes(segment))
  );
}
