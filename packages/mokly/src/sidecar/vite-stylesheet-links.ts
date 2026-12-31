import fs from "node:fs";
import path from "node:path";

import { LinkRoutes } from "./link-routes.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { viteStylesheet } from "./vite-css-paths.js";
import type { VitePathOptions } from "./vite-missing-paths.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteFile } from "./vite-urls.js";

/** Gives the path by which Vite reaches a stylesheet, with its links. */
export type StylesheetWay = (
  source: string,
  importer: string,
) => Promise<string | undefined>;

interface StylesheetImport {
  source: string;
  /** The source after the alias rules. */
  target: string;
  from: string;
  selected: string;
}

/**
 * Record the paths through a symbolic link by which an import reached `selected`. Vite gives only
 * the real path, and `way` gives the path with the links.
 *
 * Vite also looks up each CSS file that the text of a Sass or Less file names, in a comment and in
 * a branch that does not run too. So such a name gives no path. Tailwind looks up a file with
 * another suffix, and then reads another file.
 */
export async function recordStylesheetLinks(
  { paths, root }: Pick<ViteLookup, "paths" | "root">,
  { source, target, from, selected }: StylesheetImport,
  way: StylesheetWay,
  options: VitePathOptions,
): Promise<void> {
  const native = options.extensions?.join() === ".css";
  if (!paths.repositoryOwned(from) || (!native && source.endsWith(".css")))
    return;
  const id = await way(source, from).catch(() => undefined);
  const named = path.normalize((id && viteFile(id)) || selected);
  if (!viteStylesheet(named)) return;
  const links = new LinkRoutes(paths).of([target], selected, () => [
    named,
    ...stylesheetCandidates(root, target, path.dirname(from), options),
  ]);
  for (const link of links) paths.lookups.link(link, selected);
}

/**
 * Record the links of a stylesheet of the public directory, which Vite selects without a lookup.
 * Without that file, the same URL names a file below the Vite root.
 */
export function recordPublicLinks(
  { paths, root }: Pick<ViteLookup, "paths" | "root">,
  publicDir: string,
  file: string,
): void {
  if (publicDir && inside(publicDir, file))
    recordNamedLinks(paths, file, [
      path.join(root, path.relative(publicDir, file)),
    ]);
}

/** Record the links of a stylesheet that an absolute path names, unless `others` need no link. */
export function recordNamedLinks(
  paths: ModulePaths,
  file: string | undefined,
  others: readonly string[] = [],
): void {
  if (!file || !viteStylesheet(file)) return;
  let selected: string;
  try {
    selected = fs.realpathSync.native(file);
  } catch {
    return;
  }
  const files = [file, ...others];
  for (const link of new LinkRoutes(paths).of([file], selected, () => files))
    paths.lookups.link(link, selected);
}

/** Each file that Vite tries for a stylesheet import, in its order. */
function* stylesheetCandidates(
  root: string,
  target: string,
  directory: string,
  { extensions = [], tryIndex = true, tryPrefix }: VitePathOptions,
): Generator<string> {
  // A `package.json` maps a name that starts with a hash.
  if (target.startsWith("#")) return;
  const name = target.replace(/[?#].*$/, "");
  const files = function* (file: string) {
    for (const extension of extensions) yield file + extension;
  };
  // A name that starts with a slash is first a URL below the Vite root.
  const places = path.isAbsolute(name)
    ? [path.join(root, name), path.normalize(name)]
    : [path.resolve(directory, name)];
  for (const place of places) {
    yield place;
    yield* files(place);
    if (tryPrefix) {
      const partial = path.join(
        path.dirname(place),
        tryPrefix + path.basename(place),
      );
      yield partial;
      yield* files(partial);
    }
    if (!tryIndex) continue;
    yield* files(path.join(place, "index"));
    if (tryPrefix) yield* files(path.join(place, `${tryPrefix}index`));
  }
}
