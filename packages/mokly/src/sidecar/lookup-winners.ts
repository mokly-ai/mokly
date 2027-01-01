import fs from "node:fs";
import path from "node:path";

import { cooperativeYield } from "./cooperative-yield.js";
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

/** The names of a directory at the end of a request. */
export interface ChangedNames {
  readonly files: readonly string[];
  /** Those of `files` that came during the request. */
  readonly added: readonly string[];
}

/** The winners in each real directory, each with the name that the next request knows it by. */
type Winners = Map<string, Map<string, string>>;

/**
 * Find the added files at a place that a lookup of a request tries, which can be in
 * another folder than its path. `changed` is keyed by the real directories.
 */
export async function lookupWinners(
  requests: readonly ModulePaths[],
  changed: ReadonlyMap<string, ChangedNames>,
): Promise<Winners> {
  const winners: Winners = new Map();
  const names = new Set(
    [...changed.values()].flatMap(({ added }) =>
      added.map((file) => file.toLowerCase()),
    ),
  );
  if (!names.size) return winners;
  for (const paths of requests)
    for (const lookup of paths.lookups.open.values()) {
      const pause = cooperativeYield();
      if (pause) await pause;
      for (const place of places(paths, lookup, changed)) {
        const name = path.basename(place);
        if (!names.has(name.toLowerCase())) continue;
        const directory = lookupPlace(paths, path.dirname(place))?.file;
        const winner = addedFile(place, directory && changed.get(directory));
        if (!winner) continue;
        const found = winners.get(directory!) ?? new Map<string, string>();
        // A mock can have each extension, so a new one is no other winner.
        found.set(winner, "stem" in lookup ? lookup.stem : winner);
        winners.set(directory!, found);
      }
    }
  return winners;
}

/** The added file that a lookup finds at `place`. */
function addedFile(
  place: string,
  names: ChangedNames | "" | undefined,
): string | undefined {
  if (!names) return;
  const name = path.basename(place);
  if (names.files.includes(name))
    return names.added.includes(name) ? name : undefined;
  // A disk without case also finds another spelling.
  const lower = name.toLowerCase();
  const other = names.added.find((file) => file.toLowerCase() === lower);
  return other !== undefined && fs.existsSync(place) ? other : undefined;
}

/** The paths that a lookup tries. */
function places(
  paths: ModulePaths,
  lookup: OpenLookup,
  changed: ReadonlyMap<string, ChangedNames>,
): string[] {
  if ("stem" in lookup) {
    const { directory, stem } = lookup;
    const real = lookupPlace(paths, directory)?.file;
    return (changed.get(real ?? "")?.added ?? [])
      .filter((file) => path.parse(file).name === stem)
      .map((file) => path.join(directory, file));
  }
  const imports = missingImports(paths);
  try {
    if ("base" in lookup) return imports.pathPlaces(lookup.base, lookup.lookup);
    const { folder, name } = lookup;
    return [
      path.join(folder, "package.json"),
      ...imports.copyPlaces(folder, name, packageLookup),
    ];
  } catch {
    // The lookup itself gives the error of a manifest that cannot be read.
    return [];
  }
}
