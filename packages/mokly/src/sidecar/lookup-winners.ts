import fs from "node:fs";
import path from "node:path";

import { lookupPlace } from "./lookup-places.js";
import { missingImports } from "./missing-imports.js";
import type { PathLookup } from "./missing-imports.js";
import type { ModulePaths } from "./module-paths.js";

/** A lookup that a new file can win: of a path, of a package, or of a Storybook mock. */
export type OpenLookup =
  | { readonly base: string; readonly lookup: PathLookup }
  | { readonly folder: string; readonly name: string }
  | { readonly directory: string; readonly stem: string };

/** What Vite tries in a package by default, for a module or for a stylesheet. */
const packageLookup: PathLookup = {
  mainFields: ["browser", "module", "main", "sass", "less", "style"],
  resolveExtensions: [
    ...[".mjs", ".js", ".mts", ".ts", ".jsx", ".tsx", ".json"],
    ...[".css", ".scss", ".sass", ".less", ".styl", ".stylus"],
  ],
  prefix: "_",
};

/** The names of `files`, new files in the real `directory`, that can win a lookup of a request. */
export function lookupWinners(
  paths: ModulePaths,
  directory: string,
  files: readonly string[],
): string[] {
  const winners = new Set<string>();
  const lists = (folder: string) =>
    lookupPlace(paths, folder)?.file === directory;
  for (const lookup of files.length ? paths.lookups.open.values() : [])
    for (const place of places(paths, lookup, lists, files)) {
      const name = path.basename(place);
      const winner = files.find(
        (file) =>
          file === name ||
          // A disk without case also finds another spelling.
          (file.toLowerCase() === name.toLowerCase() && fs.existsSync(place)),
      );
      if (winner !== undefined && lists(path.dirname(place)))
        winners.add(winner);
    }
  return [...winners];
}

/** The paths that a lookup tries, when it can look in the directory that `lists` accepts. */
function places(
  paths: ModulePaths,
  lookup: OpenLookup,
  lists: (folder: string) => boolean,
  files: readonly string[],
): string[] {
  const imports = missingImports(paths);
  if ("base" in lookup) {
    const { base } = lookup;
    return lists(base) || lists(path.dirname(base))
      ? imports.pathPlaces(base, lookup.lookup)
      : [];
  }
  if ("stem" in lookup)
    return files
      .filter((file) => path.parse(file).name === lookup.stem)
      .map((file) => path.join(lookup.directory, file));
  const { folder, name } = lookup;
  return lists(folder)
    ? [
        path.join(folder, "package.json"),
        ...imports.copyPlaces(folder, name, packageLookup),
      ]
    : [];
}
