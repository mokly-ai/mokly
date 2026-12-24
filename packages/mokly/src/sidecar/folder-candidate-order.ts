import path from "node:path";

import type { ModuleResolution } from "../generated/sidecar/ModuleResolution.js";

import {
  resolutionExtensions,
  rewrittenExtensions,
} from "./mapped-selection.js";
import type { PackageJson } from "./package-json.js";
import { nativeLoaders } from "./resolution.js";

const scriptLoaders: Readonly<Record<string, string>> = {
  ".js": "js",
  ".mjs": "js",
  ".cjs": "js",
  ".jsx": "jsx",
  ".ts": "ts",
  ".cts": "ts",
  ".mts": "ts",
  ".tsx": "tsx",
};

/** The extension orders of esbuild 0.28.2, outside and inside `node_modules`. */
export interface ExtensionOrders {
  source: readonly string[];
  installed: readonly string[];
}

/** esbuild tries TypeScript after the last JavaScript extension in packages. */
export function extensionOrders(settings: ModuleResolution): ExtensionOrders {
  const source = resolutionExtensions(settings.resolveExtensions);
  const loaders = { ...scriptLoaders, ...nativeLoaders(settings) };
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
  };
}

function* files(base: string, extensions: readonly string[]) {
  yield base;
  for (const extension of extensions) yield base + extension;
  const extension = path.extname(base);
  for (const replacement of rewrittenExtensions[extension] ?? [])
    yield base.slice(0, -extension.length) + replacement;
}

function* indexes(directory: string, extensions: readonly string[]) {
  for (const extension of extensions)
    yield path.join(directory, "index" + extension);
}

/**
 * Each path that esbuild 0.28.2 tries for one inexact package target, in its
 * order: the file, the effective main fields, then the index files. Without
 * configured main fields, a `require` of a folder that has `module` and no
 * `main` prefers the index files.
 */
export function* folderCandidateOrder(
  base: string,
  manifest: PackageJson | undefined,
  mainFields: readonly string[],
  orders: ExtensionOrders,
  required: boolean,
): Generator<string> {
  const extensions = /(?:^|[/\\])node_modules(?:[/\\]|$)/.test(base)
    ? orders.installed
    : orders.source;
  const target = (field: string) => {
    const [value] = manifest?.values(field) ?? [];
    return typeof value === "string" && value ? value : undefined;
  };
  yield* files(base, extensions);
  if (required && !mainFields.length && target("main") === undefined)
    yield* indexes(base, extensions);
  for (const field of mainFields.length ? mainFields : ["main", "module"]) {
    const value = target(field);
    if (value === undefined) continue;
    const main = path.join(base, value);
    yield* files(main, extensions);
    yield* indexes(main, extensions);
  }
  yield* indexes(base, extensions);
}

/** The Go lowercase of esbuild folds each code point alone. */
export function foldedName(name: string): string {
  return Array.from(name, (character) =>
    character === "\u0130" ? "i" : character.toLowerCase(),
  ).join("");
}
