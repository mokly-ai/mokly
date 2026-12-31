import type { BuildOptions, ImportKind } from "esbuild";

import type { FolderTarget } from "./folder-candidates.js";
import { PackageJson, packageFolderKey } from "./package-json.js";
import { packageTarget, selectedKey } from "./package-map.js";
import { substituteTarget } from "./path-pattern.js";

/** How a failed lookup selects its build targets. */
export interface PackageSelection {
  mainFields: readonly string[];
  /** Without conditions, every declared target of the matched export key counts. */
  conditions?: ReadonlySet<string>;
}

const importKinds: ReadonlySet<ImportKind> = new Set([
  "entry-point",
  "import-statement",
  "dynamic-import",
] as const);

const requireKinds: ReadonlySet<ImportKind> = new Set([
  "require-call",
  "require-resolve",
] as const);

/** The selection of an esbuild bundle for one kind of import. */
export function bundleSelection(
  options: Pick<BuildOptions, "conditions" | "mainFields" | "platform">,
  kind: ImportKind | undefined,
): Required<PackageSelection> {
  const browser = options.platform === "browser";
  const conditions = new Set([
    browser ? "browser" : "node",
    ...(options.conditions ?? ["module"]),
  ]);
  if (kind && importKinds.has(kind)) conditions.add("import");
  if (kind && requireKinds.has(kind)) conditions.add("require");
  return {
    mainFields:
      options.mainFields ??
      (browser ? ["browser", "module", "main"] : ["main", "module"]),
    conditions,
  };
}

/** The `exports` that esbuild uses. A top-level `null` counts as no `exports`. */
export function usedExports(manifest: PackageJson | undefined): unknown {
  return manifest?.values("exports")[0] ?? undefined;
}

/** The one file that `exports` selects under the active conditions, also when it is absent. */
export function packageExportTarget(
  directory: string,
  exports: unknown,
  subpath: string,
  conditions: ReadonlySet<string>,
): string | undefined {
  return selectedExport(directory, exports, subpath, conditions)?.base;
}

/** The target of `packageExportTarget`. A folder key also gives the files of a folder. */
export function selectedExport(
  directory: string,
  exports: unknown,
  subpath: string,
  conditions: ReadonlySet<string>,
): FolderTarget | undefined {
  const keys =
    exports instanceof PackageJson ? exports.entries.map(([key]) => key) : [];
  if (!keys.some((key) => key.startsWith("."))) {
    const target =
      subpath === "." ? activeTarget(exports, conditions, false) : undefined;
    return target ? targetFile(directory, target, false) : undefined;
  }
  if (
    !(exports instanceof PackageJson) ||
    keys.some((key) => !key.startsWith(".")) ||
    subpath.includes("*")
  )
    return;
  const key = selectedKey(exports.entries, subpath);
  return key === undefined
    ? undefined
    : keyTarget(directory, exports, key, subpath, conditions);
}

/**
 * The one target inside the package that its `imports` select for a name such as `#text`.
 * A target that names another package has no file here.
 */
export function selectedImport(
  directory: string,
  manifest: PackageJson,
  name: string,
  conditions: ReadonlySet<string>,
): FolderTarget | undefined {
  const imports = manifest.values("imports")[0];
  if (!(imports instanceof PackageJson) || name.includes("*")) return;
  const key = selectedKey(imports.entries, name);
  return key === undefined
    ? undefined
    : keyTarget(directory, imports, key, name, conditions);
}

/** The file that the selected key of an `exports` or `imports` map gives a request. */
function keyTarget(
  directory: string,
  map: PackageJson,
  key: string,
  requested: string,
  conditions: ReadonlySet<string>,
): FolderTarget | undefined {
  const folder = packageFolderKey(key);
  const target = activeTarget(map.values(key)[0], conditions, folder);
  if (!target) return;
  const file = folder
    ? target + requested.slice(key.length)
    : substituteTarget(key, target, requested, "all");
  return file === undefined ? undefined : targetFile(directory, file, folder);
}

/** Like esbuild, reject a malformed escape and an escaped path separator. */
function targetFile(
  directory: string,
  target: string,
  folder: boolean,
): FolderTarget | undefined {
  if (/%(?:2f|5c|(?![\da-f]{2}))/i.test(target)) return;
  return { base: packageTarget(directory, target), exact: !folder };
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
