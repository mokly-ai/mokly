import path from "node:path";

import type { ImportKind } from "esbuild";

import type { ModuleResolution } from "../generated/sidecar/ModuleResolution.js";

import type { FolderTarget } from "./folder-candidates.js";
import { resolutionExtensions, rewrittenFiles } from "./mapped-selection.js";
import type { PackageJson } from "./package-json.js";
import { nativeLoaders } from "./resolution.js";

const defaultLoaders: Readonly<Record<string, string>> = {
  ".css": "css",
  ".json": "json",
  ".txt": "text",
  ".js": "js",
  ".mjs": "js",
  ".cjs": "js",
  ".jsx": "jsx",
  ".ts": "ts",
  ".cts": "ts",
  ".mts": "ts",
  ".tsx": "tsx",
};

/** The extension orders of esbuild 0.28.2, outside and inside `node_modules` and for CSS imports. */
export interface ExtensionOrders {
  source: readonly string[];
  installed: readonly string[];
  style: readonly string[];
}

/** One package target with the import and the manifest that decide its order. */
export interface CandidateTarget extends FolderTarget {
  manifest: PackageJson | undefined;
  kind: ImportKind;
}

/** esbuild tries TypeScript after the last JavaScript extension in packages. */
export function extensionOrders(settings: ModuleResolution): ExtensionOrders {
  const source = resolutionExtensions(settings.resolveExtensions);
  const loaders = { ...defaultLoaders, ...nativeLoaders(settings) };
  const loader = (extension: string) => {
    for (let dot = 0; dot >= 0; dot = extension.indexOf(".", dot + 1)) {
      const key = extension.slice(dot);
      if (Object.hasOwn(loaders, key)) return loaders[key];
    }
    return undefined;
  };
  const typescript = (extension: string) =>
    ["ts", "tsx"].includes(loader(extension) ?? "");
  const split =
    source.findLastIndex((extension) =>
      ["js", "jsx"].includes(loader(extension) ?? ""),
    ) + 1;
  const other = (extension: string) => !typescript(extension);
  return {
    source,
    installed: split
      ? [
          ...source.slice(0, split).filter(other),
          ...source.filter(typescript),
          ...source.slice(split).filter(other),
        ]
      : [],
    style: source.filter((extension) =>
      ["css", "local-css", "global-css", undefined].includes(loader(extension)),
    ),
  };
}

function targetExtensions(
  { base, kind }: Pick<CandidateTarget, "base" | "kind">,
  orders: ExtensionOrders,
): readonly string[] {
  if (["import-rule", "composes-from"].includes(kind)) return orders.style;
  return /(?:^|[/\\])node_modules(?:[/\\]|$)/.test(base)
    ? orders.installed
    : orders.source;
}

function* files(base: string, extensions: readonly string[]) {
  yield base;
  for (const extension of extensions) yield base + extension;
  yield* rewrittenFiles(base);
}

function* indexes(directory: string, extensions: readonly string[]) {
  for (const extension of extensions)
    yield path.join(directory, "index" + extension);
}

/**
 * Each path that esbuild 0.28.2 tries for one package target, in its order: the
 * file, the effective main fields, then the index files. An exact target has
 * only its own file and the TypeScript files of a JavaScript name. Without
 * configured main fields, a `require` of a folder that has `module` and no
 * `main` prefers the index files.
 */
export function* folderCandidateOrder(
  target: CandidateTarget,
  mainFields: readonly string[],
  orders: ExtensionOrders,
): Generator<string> {
  yield* besideCandidates(target, orders);
  if (!target.exact)
    yield* insideCandidates(target, mainFields, orders, "module");
}

/** The paths that esbuild tries before it looks into the folder of a target. */
export function* besideCandidates(
  target: Pick<CandidateTarget, "base" | "exact" | "kind">,
  orders: ExtensionOrders,
): Generator<string> {
  yield* files(
    target.base,
    target.exact ? [] : targetExtensions(target, orders),
  );
}

/**
 * The paths that esbuild tries in the folder of a target. For an import of a
 * folder that has `module` and no `main`, esbuild keeps the index file as a
 * second result, and uses it when another import loads that file. `first`
 * names which of the two an import gets.
 */
export function* insideCandidates(
  { base, manifest, kind }: Omit<CandidateTarget, "exact">,
  mainFields: readonly string[],
  orders: ExtensionOrders,
  first: "module" | "index",
): Generator<string> {
  const extensions = targetExtensions({ base, kind }, orders);
  const target = (field: string) => {
    const [value] = manifest?.values(field) ?? [];
    return typeof value === "string" && value ? value : undefined;
  };
  if (
    (kind === "require-call" || first === "index") &&
    !mainFields.length &&
    target("main") === undefined
  )
    yield* indexes(base, extensions);
  for (const field of mainFields.length ? mainFields : ["main", "module"]) {
    const value = target(field);
    if (value === undefined) continue;
    const main = path.resolve(path.join(base, value));
    yield* files(main, extensions);
    yield* indexes(main, extensions);
  }
  yield* indexes(base, extensions);
}

/** Capital letters newer than the Unicode 15 tables of the Go release in esbuild 0.28.2. */
const unfolded =
  /[\u1c89\ua7cb\ua7cc\ua7ce\ua7d2\ua7d4\ua7da\ua7dc\u{10d50}-\u{10d65}\u{16ea0}-\u{16eb8}]/u;

/** The Go lowercase of esbuild folds each code point alone. */
export function foldedName(name: string): string {
  if (/^[ -~]*$/.test(name)) return name.toLowerCase();
  return Array.from(name, (character) => {
    if (character === "\u0130") return "i";
    return unfolded.test(character) ? character : character.toLowerCase();
  }).join("");
}
